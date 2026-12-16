#include "brush.h"

#include <QApplication>
#include <QAudioSink>
#include <QDir>
#include <QElapsedTimer>
#include <QFile>
#include <QKeyEvent>
#include <QMediaDevices>
#include <QMouseEvent>
#include <QProcess>
#include <QSaveFile>
#include <QScreen>
#include <QSettings>
#include <QShortcut>
#include <QStandardPaths>
#include <QTemporaryDir>
#include <QTimer>
#include <QWheelEvent>
#include <QWidget>
#include <cmath>

static QString dataDir() { return QStandardPaths::writableLocation(QStandardPaths::GenericDataLocation); }
static QString installedPath() { return dataDir() + "/thornkeep/Thornkeep"; }

static QByteArray readFile(const QString &name) {
    QFile f(name);
    if (!f.open(QFile::ReadOnly))
        qFatal("Cannot open %s", qPrintable(name));
    return f.readAll();
}

static bool writeFile(const QString &name, const QByteArray &bytes, bool executable = false) {
    if (!QDir().mkpath(QFileInfo(name).absolutePath()))
        return false;
    QSaveFile f(name);
    if (!f.open(QIODevice::WriteOnly) || f.write(bytes) != bytes.size())
        return false;
    if (executable && !f.setPermissions(QFile::ReadOwner | QFile::WriteOwner | QFile::ExeOwner))
        return false;
    return f.commit();
}

static QImage icon(const QImage &atlas) {
    return atlas.copy(0, 0, atlas.width() / 4, atlas.height() / 4)
        .scaled(256, 256, Qt::IgnoreAspectRatio, Qt::SmoothTransformation);
}

static bool install(const QImage &atlas) {
    auto path = installedPath();
    if (path.contains('\n') || path.contains('\r'))
        return false;
    const auto icons = dataDir() + "/icons/hicolor/256x256/apps";
    if (!QDir().mkpath(icons) || !icon(atlas).save(icons + "/thornkeep.png"))
        return false;
    for (const auto c : QString("\\\"$\x60"))
        path.replace(QString(c), QString("\\") + c);
    path.replace("\\", "\\\\").replace("%", "%%");
    const auto entry = QString("[Desktop Entry]\nType=Application\nName=Thornkeep\n"
                               "Comment=Defend the last moon moth\nIcon=thornkeep\nExec=\"%1\"\n"
                               "Terminal=false\nCategories=Game;StrategyGame;\n")
                           .arg(path);
    if (!writeFile(dataDir() + "/applications/thornkeep.desktop", entry.toUtf8()))
        return false;
    return writeFile(installedPath(), readFile(QCoreApplication::applicationFilePath()), true);
}

// Only expose game actions to the scripts, keeping the window and filesystem native.
class Desktop : public QObject {
    Q_OBJECT
    QSettings prefs;
    QProcess updater;
    std::unique_ptr<QTemporaryDir> stage;
    std::unique_ptr<QAudioSink> audio;
    QIODevice *stream = nullptr;
    QWidget *window;
    bool testing;

public:
    explicit Desktop(QWidget *w, bool test) : window(w), testing(test) {
        connect(&updater, &QProcess::finished, this, [this](int code, QProcess::ExitStatus status) {
            const QString result = QString::fromUtf8(updater.readAllStandardOutput()).trimmed();
            const auto errors = updater.readAllStandardError();
            if (!errors.isEmpty())
                qWarning("%s", errors.constData());
            pending = status == QProcess::NormalExit && code == 0 && result == "installed";
            message = pending            ? "Installed. Your next run will use the new build."
                      : result.isEmpty() ? "Update failed. Check your connection and dependencies."
                                         : result;
            stage.reset();
            busy = false;
        });
        connect(&updater, &QProcess::errorOccurred, this, [this](QProcess::ProcessError error) {
            if (error == QProcess::FailedToStart) {
                busy = false;
                message = "Could not start the updater.";
            }
        });
    }
    bool busy = false, pending = false;
    QString message;
    Q_INVOKABLE QString version() const { return REVISION; }
    Q_INVOKABLE QString setting(QString name, QString fallback) const {
        return testing ? fallback : prefs.value(name, fallback).toString();
    }
    Q_INVOKABLE void store(QString name, QString value) {
        if (!testing) {
            prefs.setValue(name, value);
            prefs.sync();
        }
    }
    Q_INVOKABLE void quit() { window->close(); }
    Q_INVOKABLE void fullscreen() {
        if (window->isFullScreen())
            window->showNormal();
        else
            window->showFullScreen();
    }
    Q_INVOKABLE void chime(double hz) {
        if (testing)
            return;
        if (!audio) {
            const auto device = QMediaDevices::defaultAudioOutput();
            if (device.isNull())
                return;
            QAudioFormat f;
            f.setSampleRate(48000);
            f.setChannelCount(1);
            f.setSampleFormat(QAudioFormat::Int16);
            audio = std::make_unique<QAudioSink>(device, f);
            audio->setBufferSize(16000);
            stream = audio->start();
        }
        if (!stream || audio->state() == QAudio::StoppedState || audio->bytesFree() < 10000)
            return;
        qint16 samples[5000];
        for (int i = 0; i < 5000; i++)
            samples[i] =
                2800 * std::sin(2 * M_PI * hz * i / 48000) * std::min(i / 160., 1.) * std::exp(-i / 940.);
        stream->write(reinterpret_cast<const char *>(samples), sizeof(samples));
    }
    Q_INVOKABLE QString status() const { return message; }
    Q_INVOKABLE bool updating() const { return busy; }
    Q_INVOKABLE bool ready() const { return pending; }
    Q_INVOKABLE void download(QString channel) {
        if (testing || busy || pending)
            return;
        stage = std::make_unique<QTemporaryDir>();
        if (!stage->isValid()) {
            message = "No space to stage an update.";
            return;
        }
        busy = true;
        message = channel == "stable" ? "Checking the latest Linux release…" : "Building the latest main…";
        updater.setWorkingDirectory(stage->path());
        updater.start("timeout", {"-k", "5", "240", "bash", "-c", QString::fromUtf8(readFile(":/update.sh")),
                                  "thornkeep", channel, REVISION, installedPath(),
                                  QCoreApplication::applicationFilePath()});
    }
    Q_INVOKABLE bool restart(int map, QString difficulty, QString custom = {}, QString mode = {}) {
        QStringList args;
        if (!custom.isEmpty())
            args = {"--custom", custom};
        else if (map >= 0)
            args = {"--map", QString::number(map), difficulty, mode};
        if (pending && QProcess::startDetached(installedPath(), args)) {
            // A frame can request the restart. Let Qt finish painting before it closes the Wayland window.
            pending = false;
            QTimer::singleShot(0, qApp, &QCoreApplication::quit);
            return true;
        }
        message = "Open Thornkeep again from the app launcher to update.";
        return false;
    }
};

class Game : public QWidget {
    Desktop desktop;
    Brush board, trail, screen;
    QJSEngine engine;
    QJSValue ui;
    QTimer timer;
    QElapsedTimer clock;
    QTransform transform;
    double stageHeight = 941;
    QImage menuBackdrop;
    qint64 menuField = 0;
    static QJSValue checked(QJSValue r) {
        if (r.isError())
            qFatal("%s\n%s", qPrintable(r.toString()), qPrintable(r.property("stack").toString()));
        return r;
    }
    QJSValue call(QString name, QJSValueList args = {}) { return checked(ui.property(name).call(args)); }
    void pointer(QMouseEvent *event, bool click) {
        const auto pos = transform.inverted().map(event->position());
        const auto over = call("pointer", {pos.x(), pos.y(), click, event->buttons().testFlag(Qt::LeftButton)}).toBool();
        setCursor(over ? Qt::PointingHandCursor : Qt::ArrowCursor);
        update();
    }

public:
    Game(const QImage &atlas, bool test, const QStringList &args)
        : desktop(this, test), board(atlas, true, Brush::landscape("moonveil")), trail(atlas, true), screen(atlas) {
        setWindowTitle("Thornkeep · The Last Moth");
        setWindowIcon(QPixmap::fromImage(icon(atlas)));
        setAttribute(Qt::WA_OpaquePaintEvent);
        setMouseTracking(true);
        setMinimumSize(820, 520);
        if (!board.hasGround() || atlas.isNull())
            qFatal("Missing Qt WebP support. Install qt6-imageformats.");
        auto global = engine.globalObject();
        for (QObject *object : QList<QObject *>{&desktop, &board, &trail, &screen})
            QJSEngine::setObjectOwnership(object, QJSEngine::CppOwnership);
        global.setProperty("desktop", engine.newQObject(&desktop));
        global.setProperty("board", engine.newQObject(&board));
        global.setProperty("trail", engine.newQObject(&trail));
        global.setProperty("screen", engine.newQObject(&screen));
        QString program;
        for (auto file : {":/enemies.js", ":/clearings.js", ":/campaign.js", ":/effects.js", ":/spirits.js",
                          ":/garden.js", ":/campaign-modes.js", ":/planning.js", ":/statistics.js", ":/game.js",
                          ":/custom.js", ":/controls.js", ":/apparitions.js", ":/forest.js", ":/desktop.js"})
            program += QString::fromUtf8(readFile(file)) + "\n";
        ui = checked(engine.evaluate(program, "Thornkeep"));
        // Match the keys before Shift turns them into layout-specific punctuation.
        auto speedShortcut = [this](Qt::Key key, const char *action) {
            auto *shortcut = new QShortcut(Qt::SHIFT | key, this, [this, action] { call("key", {action}); });
            shortcut->setAutoRepeat(false);
        };
        speedShortcut(Qt::Key_Period, "faster");
        speedShortcut(Qt::Key_Comma, "slower");
        if (args.size() >= 3 && args[1] == "--map")
            call("load", {args[2].toInt(), args.value(3), args.value(4)});
        if (args.size() == 3 && args[1] == "--custom")
            call("loadCustom", {args[2]});
        connect(&timer, &QTimer::timeout, this, [this] {
            if (isVisible() && !isMinimized())
                update();
        });
        clock.start();
        timer.setTimerType(Qt::PreciseTimer);
        timer.start(33);
    }
    void checkGame() {
        resize(1440, 960);
        grab();
        call("updates"); // Open Settings and render all landscape thumbnails.
        grab();
        call("key", {"escape"});
        grab();
        call("key", {"enter"});
        grab();
        call("key", {"enter"});
        grab();
        for (int i = 0; i < 3; ++i) {
            call("key", {"l"});
            if (!board.hasGround())
                qFatal("Missing landscape artwork.");
            grab();
        }
        call("check");
        QEvent away(QEvent::WindowDeactivate);
        QCoreApplication::sendEvent(this, &away);
        call("checkPause");
        grab();
    }

protected:
    void paintEvent(QPaintEvent *) override {
        const double scale = qMin(width() / 1672., height() / 941.);
        stageHeight = qMin(1116., height() / scale);
        transform =
            QTransform::fromTranslate((width() - 1672 * scale) / 2., (height() - stageHeight * scale) / 2.);
        transform.scale(scale, scale);
        QPainter target(this);
        // The menu and the cached board are opaque. Only clear the margins.
        const int mx = qCeil((width() - 1672 * scale) / 2.);
        const int my = qCeil((height() - 941 * scale) / 2.);
        const QColor edge("#040f0d");
        if (mx > 0) {
            target.fillRect(0, 0, mx, height(), edge);
            target.fillRect(width() - mx, 0, mx, height(), edge);
        }
        if (my > 0) {
            target.fillRect(0, 0, width(), my, edge);
            target.fillRect(0, height() - my, width(), my, edge);
        }
        target.setTransform(transform);
        screen.bind(&target);
        const double offset = (stageHeight - 941) / 2;
        target.translate(0, offset);
        if (call("atMenu").toBool()) {
            // Bake the vignette with the cover crop. Only fireflies, the crest
            // and controls move while the window and landscape stay the same.
            const auto device = target.deviceTransform();
            const auto pixels = device.mapRect(QRectF(0, -offset, 1672, stageHeight)).toRect();
            const auto &field = board.field();
            if (menuBackdrop.size() != pixels.size() || menuField != field.cacheKey()) {
                menuField = field.cacheKey();
                menuBackdrop = QImage(pixels.size(), QImage::Format_RGB32);
                QPainter paint(&menuBackdrop);
                paint.setRenderHint(QPainter::SmoothPixmapTransform);
                const double w = field.height() * 1672 / stageHeight;
                paint.drawImage(menuBackdrop.rect(), field, QRectF((field.width() - w) / 2, 0, w, field.height()));
                paint.scale(pixels.width() / 1672., pixels.height() / stageHeight);
                QRadialGradient shade(836, stageHeight * .61, 765);
                shade.setColorAt(0, QColor(1, 10, 17, 251));
                shade.setColorAt(.42, QColor(2, 15, 21, 223));
                shade.setColorAt(1, QColor(1, 9, 14, 24));
                paint.fillRect(QRectF(0, 0, 1672, stageHeight), shade);
            }
            target.drawImage(device.inverted().mapRect(QRectF(pixels)), menuBackdrop);
        } else {
            menuBackdrop = {};
        }
        const auto fighting =
            call("frame", {qMin(clock.restart() / 1000., 0.2), stageHeight, isActiveWindow()}).toBool();
        screen.bind(nullptr);
        const int interval = fighting ? 16 : isActiveWindow() ? 33 : 125;
        if (timer.interval() != interval)
            timer.setInterval(interval);
    }
    void wheelEvent(QWheelEvent *e) override {
        const double rows = e->pixelDelta().y() ? e->pixelDelta().y() / (60. * transform.m22())
                                                 : e->angleDelta().y() / 120.;
        if (call("scroll", {-rows}).toBool()) {
            e->accept();
            update();
        } else e->ignore();
    }
    void mouseMoveEvent(QMouseEvent *e) override { pointer(e, false); }
    void mousePressEvent(QMouseEvent *e) override {
        if (e->button() == Qt::LeftButton)
            pointer(e, true);
        else if (e->button() == Qt::RightButton)
            call("back");
        update();
    }
    void leaveEvent(QEvent *) override { call("pointer", {-1, -1, false}); }
    bool event(QEvent *event) override {
        // QWidget normally consumes Tab for widget focus before keyPressEvent.
        if (event->type() == QEvent::KeyPress) {
            auto *key = static_cast<QKeyEvent *>(event);
            if (key->key() == Qt::Key_Tab || key->key() == Qt::Key_Backtab) {
                call("key", {key->key() == Qt::Key_Backtab || key->modifiers().testFlag(Qt::ShiftModifier)
                                 ? "backtab" : "tab"});
                update();
                return true;
            }
        }
        if (event->type() == QEvent::WindowDeactivate)
            call("blur");
        return QWidget::event(event);
    }
    void keyPressEvent(QKeyEvent *e) override {
        if (e->isAutoRepeat())
            return;
        if (e->key() == Qt::Key_Return || e->key() == Qt::Key_Enter)
            call("key", {"enter"});
        else if (e->key() == Qt::Key_Up)
            call("key", {"up"});
        else if (e->key() == Qt::Key_Down)
            call("key", {"down"});
        else if (e->key() == Qt::Key_Left)
            call("key", {"left"});
        else if (e->key() == Qt::Key_Right)
            call("key", {"right"});
        else if (e->key() == Qt::Key_Escape)
            call("key", {"escape"});
        else if (e->key() == Qt::Key_F11)
            desktop.fullscreen();
        else
            call("key", {e->text().toLower()});
        update();
    }
    void closeEvent(QCloseEvent *event) override {
        if (desktop.busy) {
            desktop.message = "Wait for the update to finish before closing.";
            call("updates");
            event->ignore();
        }
    }
};

int main(int argc, char **argv) {
    const bool test = argc > 1 && QByteArray(argv[1]) == "--self-test";
    const bool installing = argc > 1 && QByteArray(argv[1]) == "--install";
    if (test || installing)
        qputenv("QT_QPA_PLATFORM", "offscreen");
    QApplication app(argc, argv);
    app.setOrganizationName("Thornkeep");
    app.setApplicationName("Thornkeep");
    app.setDesktopFileName("thornkeep");
    QImage atlas(":/botany.webp");
    if (installing) {
        if (!install(atlas)) {
            fprintf(stderr, "Could not install Thornkeep in the user data directory.\n");
            return 1;
        }
        puts("Installed Thornkeep in your app launcher.");
        return 0;
    }
    Game game(atlas, test, app.arguments());
    if (test) {
        game.checkGame();
        puts("Thornkeep " REVISION " passed its native self-test.");
        return 0;
    }
    game.resize(app.primaryScreen()
                    ->availableSize()
                    .scaled(1500, 1000, Qt::KeepAspectRatio)
                    .boundedTo(app.primaryScreen()->availableSize() * 0.92));
    game.show();
    return app.exec();
}
#include "main.moc"

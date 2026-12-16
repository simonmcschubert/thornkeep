#pragma once

#include <QCache>
#include <QHash>
#include <QJSEngine>
#include <QPainter>
#include <QStaticText>
#include <QtMath>

// Game coordinates are always in the artwork's 1672 by 941 frame. Only the
// live layer is painted every frame. The board and trail keep their own cache.
class Brush : public QObject {
    Q_OBJECT
    QImage atlas;
    QImage ground;
    QImage image;
    QImage scaled;
    bool presented = false;
    QPainter cache;
    QPainter *p = nullptr;

    static QColor color(const QString &hex) {
        // The shared palette uses RRGGBBAA, while Qt expects AARRGGBB.
        if (hex.size() == 9)
            return QColor("#" + hex.right(2) + hex.mid(1, 6));
        return QColor(hex);
    }

    // Positive or zero keys are motion frames, negative keys are static sprites.
    // Towers and units share a single budget, including at high DPI.
    void drawCached(int key, const QImage &sheet, const QRect &source, const QRectF &target) {
        static QCache<QPair<int, QSize>, QImage> poses(10 * 1024 * 1024);
        const QTransform device = p->deviceTransform();
        const QRectF mapped = device.mapRect(target);
        const QSize size = mapped.size().toSize();
        const QPair<int, QSize> slot{key, size};
        QImage *cached = poses.object(slot);
        if (!cached) {
            cached = new QImage(sheet.copy(source).scaled(size, Qt::IgnoreAspectRatio, Qt::SmoothTransformation));
            if (!poses.insert(slot, cached, cached->sizeInBytes()))
                return p->drawImage(target, sheet, source);
        }
        p->drawImage(device.inverted().mapRect(QRectF(mapped.topLeft().toPoint(), size)), *cached);
    }

public:
    explicit Brush(const QImage &sprites, bool cached = false, const QImage &field = {})
        : atlas(sprites), ground(field.convertToFormat(QImage::Format_RGB32)) {
        if (cached) {
            image = QImage(1672, 941, hasGround() ? QImage::Format_RGB32 : QImage::Format_ARGB32_Premultiplied);
            image.fill(Qt::transparent);
            cache.begin(&image);
            bind(&cache);
        }
    }
    bool hasGround() const { return !ground.isNull(); }
    const QImage &field() const { return ground; }
    static QImage landscape(const QString &name) {
        // Decode the three landscapes at startup. QImage shares their pixels
        // with the active board, so switching mid-wave only changes a reference.
        static const QHash<QString, QImage> fields = {
            {"terrace", QImage(":/terrace.webp").convertToFormat(QImage::Format_RGB32)},
            {"moonveil", QImage(":/moonveil.webp").convertToFormat(QImage::Format_RGB32)},
            {"eclipse", QImage(":/eclipse.webp").convertToFormat(QImage::Format_RGB32)},
        };
        return fields.value(name);
    }
    Q_INVOKABLE void backdrop(const QString &name) {
        ground = landscape(name);
        presented = false;
    }
    Q_INVOKABLE void vista(const QString &name, double x, double y, int w, int h) {
        static QHash<QPair<QString, QSize>, QImage> maps;
        const QPair<QString, QSize> key{name, QSize(w, h)};
        if (!maps.contains(key))
            maps.insert(key, landscape(name).scaled(key.second, Qt::IgnoreAspectRatio, Qt::SmoothTransformation));
        p->drawImage(QPointF(x, y), maps.value(key));
    }
    Q_INVOKABLE void thumbnail(const QString &name, double x, double y) {
        static QHash<QString, QImage> thumbnails;
        if (!thumbnails.contains(name))
            thumbnails.insert(name, landscape(name).scaledToWidth(220, Qt::SmoothTransformation).copy(0, 0, 220, 88));
        p->drawImage(QPointF(x, y), thumbnails.value(name));
    }
    void bind(QPainter *target) {
        p = target;
        if (p)
            p->setRenderHints(QPainter::Antialiasing | QPainter::SmoothPixmapTransform);
    }
    Q_INVOKABLE void clear(const QString &fill = {}) {
        if (image.isNull())
            return;
        // Flatten the field and the static board once per edit. During combat
        // this saves a second full-window resample and alpha blend every frame.
        if (hasGround()) {
            presented = false;
            p->drawImage(0, 0, ground);
            return;
        }
        p->save();
        // Overwrite the whole trail with its base tint in one pass.
        p->setCompositionMode(QPainter::CompositionMode_Source);
        p->fillRect(image.rect(), fill.isEmpty() ? QColor(Qt::transparent) : color(fill));
        p->restore();
    }
    Q_INVOKABLE void overlay(Brush *layer) {
        if (!layer->hasGround()) {
            p->drawImage(0, 0, layer->image);
            return;
        }
        // Snap the cached board to physical pixels, including on fractional
        // scaling. Only resample once the board survives a second frame.
        const QTransform device = p->deviceTransform();
        const QRect pixels = device.mapRect(QRectF(layer->image.rect())).toRect();
        const QRectF target = device.inverted().mapRect(QRectF(pixels));
        if (!layer->presented || pixels.size() == layer->image.size()) {
            layer->presented = true;
            layer->scaled = {};
            p->drawImage(target, layer->image);
            return;
        }
        if (layer->scaled.size() != pixels.size()) {
            layer->scaled = QImage(pixels.size(), QImage::Format_RGB32);
            QPainter resample(&layer->scaled);
            resample.setRenderHint(QPainter::SmoothPixmapTransform);
            resample.drawImage(layer->scaled.rect(), layer->image);
        }
        p->drawImage(target, layer->scaled);
    }
    Q_INVOKABLE void save() { p->save(); }
    Q_INVOKABLE void restore() { p->restore(); }
    Q_INVOKABLE void translate(double x, double y) { p->translate(x, y); }
    Q_INVOKABLE void scale(double factor) { p->scale(factor, factor); }
    Q_INVOKABLE void rotate(double radians) { p->rotate(qRadiansToDegrees(radians)); }
    Q_INVOKABLE void opacity(double value) { p->setOpacity(value); }
    Q_INVOKABLE void rect(double x, double y, double w, double h, QString fill) {
        p->fillRect(QRectF(x, y, w, h), color(fill));
    }
    // The modal surrounds are static while navigating. Keep just the current
    // size and landscape, including the shaded canopy and mirrored leafwork.
    Q_INVOKABLE void panel(const QString &name, double x, double y, int w, int h) {
        static QImage frame;
        static QString source;
        const QSize size(w + 32, h + 32);
        if (frame.size() != size || source != name) {
            source = name;
            frame = QImage(size, QImage::Format_ARGB32_Premultiplied);
            frame.fill(Qt::transparent);
            QPainter paint(&frame);
            paint.setRenderHints(QPainter::Antialiasing | QPainter::SmoothPixmapTransform);
            paint.translate(16, 16);
            const QRectF bounds(0, 0, w, h);
            QLinearGradient base(0, 0, 0, h);
            base.setColorAt(0, QColor("#123337"));
            base.setColorAt(qMin(220, h) / double(h), QColor("#081d24"));
            base.setColorAt(1, QColor("#061319"));
            paint.fillRect(bounds, base);
            const auto view = landscape(name);
            const int band = qMin(220, h);
            paint.drawImage(QRectF(0, 0, w, band), view, QRectF(0, 0, view.width(), view.width() * band / w));
            QLinearGradient shade(0, 0, 0, band);
            shade.setColorAt(0, QColor(4, 17, 24, 90));
            shade.setColorAt(0.55, QColor(10, 32, 38, 229));
            shade.setColorAt(1, QColor("#081d24"));
            paint.fillRect(QRectF(0, 0, w, band), shade);
            paint.setPen(QPen(QColor("#c79b56"), 2));
            paint.drawRect(bounds);
            paint.setPen(QPen(QColor(241, 212, 148, 106), 1));
            paint.drawRect(bounds.adjusted(6, 6, -6, -6));
            static const QImage corner(":/corner.webp");
            for (int i = 0; i < 4; ++i) {
                paint.save();
                paint.translate(i & 1 ? w : 0, i & 2 ? h : 0);
                paint.scale(i & 1 ? -1 : 1, i & 2 ? -1 : 1);
                paint.drawImage(QRectF(-13, -13, 98, 92), corner);
                paint.restore();
            }
        }
        p->drawImage(QPointF(x - 16, y - 16), frame);
    }
    Q_INVOKABLE void control(double x, double y, double w, double h, const QString &state) {
        const bool active = state == "active", primary = state == "primary", hover = state == "hover";
        QLinearGradient surface(x, y, x, y + h);
        if (primary) {
            surface.setColorAt(0, QColor("#fff2bd"));
            surface.setColorAt(1, QColor("#d99542"));
        } else {
            surface.setColorAt(0, QColor(active ? "#166763" : hover ? "#265151" : "#163237"));
            surface.setColorAt(1, QColor(active ? "#073a3c" : "#091d26"));
        }
        p->setBrush(surface);
        p->setPen(QPen(QColor(active || primary || hover ? "#f5cf83" : "#486264"), 1.4));
        p->drawRoundedRect(QRectF(x, y, w, h), 5, 5);
    }
    Q_INVOKABLE void box(double x, double y, double w, double h, double radius, QString fill, QString edge) {
        p->setBrush(color(fill));
        if (edge.isEmpty())
            p->setPen(Qt::NoPen);
        else
            p->setPen(QPen(color(edge), 1.4));
        p->drawRoundedRect(QRectF(x, y, w, h), radius, radius);
    }
    Q_INVOKABLE void outline(double x, double y, double w, double h, QString edge, double width) {
        p->setPen(QPen(color(edge), width));
        p->setBrush(Qt::NoBrush);
        p->drawRect(QRectF(x, y, w, h));
    }
    Q_INVOKABLE void oval(double x, double y, double rx, double ry, QString fill) {
        p->setPen(Qt::NoPen);
        p->setBrush(color(fill));
        p->drawEllipse(QPointF(x, y), rx, ry);
    }
    Q_INVOKABLE void ring(double x, double y, double rx, double ry, QString edge, double width, bool dashed) {
        p->setPen(QPen(color(edge), width, dashed ? Qt::DashLine : Qt::SolidLine));
        p->setBrush(Qt::NoBrush);
        p->drawEllipse(QPointF(x, y), rx, ry);
    }
    Q_INVOKABLE void glow(double x, double y, double r, QString ink) {
        QColor tint = color(ink);
        QRadialGradient light(x, y, r);
        light.setColorAt(0, tint);
        tint.setAlpha(0);
        light.setColorAt(1, tint);
        p->fillRect(QRectF(x - r, y - r, 2 * r, 2 * r), light);
    }
    Q_INVOKABLE void line(QJSValue points, QString ink, double weight, bool glow = false) {
        QPolygonF path;
        const int n = points.property("length").toInt();
        for (int i = 0; i < n; ++i) {
            const auto v = points.property(i);
            path.append({v.property(0).toNumber(), v.property(1).toNumber()});
        }
        if (glow) {
            p->setPen(QPen(QColor(255, 191, 74, 60), 15, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
            p->drawPolyline(path);
        }
        p->setPen(QPen(color(ink), weight, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
        p->drawPolyline(path);
    }
    Q_INVOKABLE void trim(const QString &name, double x, double y, double width, double height) {
        // Keep one scaled copy per placement. Snap to whole device pixels so
        // subpixel placement cannot trigger resampling during combat.
        static QHash<QString, QImage> art;
        static QHash<QPair<QString, int>, QImage> sized;
        const QTransform device = p->deviceTransform();
        const QRect pixels = device.mapRect(QRectF(x, y, width, height)).toRect();
        QImage &frame = sized[{name, qRound(width)}];
        if (frame.size() != pixels.size()) {
            if (!art.contains(name))
                art.insert(name, QImage(":/" + name + ".webp").convertToFormat(QImage::Format_ARGB32_Premultiplied));
            frame = art[name].scaled(pixels.size(), Qt::IgnoreAspectRatio, Qt::SmoothTransformation);
        }
        p->drawImage(device.inverted().mapRect(QRectF(pixels)), frame);
    }
    Q_INVOKABLE void terrain(int id, double x, double y, double width, double height) {
        static const QImage sheet = QImage(":/terrain.webp").convertToFormat(QImage::Format_ARGB32_Premultiplied);
        const int w = sheet.width() / 2, h = sheet.height() / 7;
        p->drawImage(QRectF(x - width / 2, y - height / 2, width, height), sheet,
                     QRect((id % 2) * w, (id / 2) * h, w, h));
    }
    Q_INVOKABLE void nest(double x, double y, double width) {
        static const QImage moth(":/nest.webp");
        p->drawImage(QRectF(x - width / 2, y - width / 3, width, width * 2 / 3), moth);
    }
    Q_INVOKABLE void stamp(int frame, double x, double y, double width, double height, bool flip) {
        static const QImage motion = QImage(":/motion.webp").convertToFormat(QImage::Format_ARGB32_Premultiplied);
        static const QImage turns = QImage(":/turns.webp").convertToFormat(QImage::Format_ARGB32_Premultiplied);
        const int pose = frame;
        const auto &sheet = frame >= 368 ? turns : motion;
        const bool wide = frame >= 352 && frame < 368;
        if (frame >= 368)
            frame -= 368;
        const int unit = sheet.width() / 16;
        const QRect src((frame % 16) * unit, (frame / 16) * unit, wide ? 2 * unit : unit, unit);
        // All open plots use the same frame and size on the fixed-resolution board.
        // Resampling once saves up to 198 smooth scales on every hover.
        if (pose == 320) {
            static const QImage plot = sheet.copy(src).scaled(qRound(width), qRound(height),
                                                            Qt::IgnoreAspectRatio, Qt::SmoothTransformation);
            p->drawImage(QPointF(x - width / 2, y - height / 2), plot);
            return;
        }
        if (flip) {
            p->save();
            p->translate(x * 2, 0);
            p->scale(-1, 1);
        }
        const QRectF target(x - width / 2, y - height / 2, width, height);
        // Creatures, status effects and the moon moth repeat at fixed scales.
        if (pose < 320 || (pose >= 335 && pose <= 341) || pose >= 352)
            drawCached(pose, sheet, src, target);
        else
            p->drawImage(target, sheet, src);
        if (flip)
            p->restore();
    }
    Q_INVOKABLE void spread(int kind, const QByteArray &coverage, int cols, int rows) {
        static const QImage fields = QImage(":/territories.webp").convertToFormat(QImage::Format_RGB32);
        if (coverage.size() != cols * rows)
            return;
        const QImage mask(reinterpret_cast<const uchar *>(coverage.constData()), cols, rows, cols, QImage::Format_Alpha8);
        const int w = fields.width() / 2, h = fields.height() / 2;
        static QImage patch(w, h, QImage::Format_ARGB32_Premultiplied);
        QPainter paint(&patch);
        paint.drawImage(0, 0, fields, (kind % 2) * w, (kind / 2) * h, w, h);
        paint.setRenderHint(QPainter::SmoothPixmapTransform);
        paint.setCompositionMode(QPainter::CompositionMode_DestinationIn);
        paint.drawImage(patch.rect(), mask);
        paint.end();
        p->drawImage(0, 0, patch);
    }
    Q_INVOKABLE void apparition(int frame, double x, double y, double size, double angle, double projection,
                                bool flip = false) {
        static const QImage sheet = QImage(":/apparitions.webp").convertToFormat(QImage::Format_ARGB32_Premultiplied);
        const int unit = sheet.width() / 4;
        p->save();
        p->translate(x, y);
        p->scale(flip ? -1 : 1, projection);
        p->rotate(qRadiansToDegrees(angle));
        p->drawImage(QRectF(-size / 2, -size / 2, size, size),
                     sheet, QRect((frame % 4) * unit, (frame / 4) * unit, unit, unit));
        p->restore();
    }
    Q_INVOKABLE void sprite(int id, double x, double y, double size, bool flip = false) {
        // Keep sprite indices in sync with spriteFrame in src/canvas.js.
        if (id >= 16 && id < 36)
            return stamp((id - 16) * 16, x, y, size, size, flip);
        static const QImage habitats = QImage(":/habitats.webp").convertToFormat(QImage::Format_ARGB32_Premultiplied);
        static const QImage ruins = QImage(":/relics.webp").convertToFormat(QImage::Format_ARGB32_Premultiplied);
        static const QImage magic = QImage(":/magic.webp").convertToFormat(QImage::Format_ARGB32_Premultiplied);
        static const QImage bosses(":/boss-levels.webp");
        static const QImage spirits(":/spirits.webp");
        static const QImage mutations(":/mutations.webp");
        struct Sheet {
            const QImage &image;
            int first, cols, rows;
        };
        const auto [sheet, first, cols, rows] = id >= 128 ? Sheet{habitats, 128, 4, 3}
                                            : id >= 100 ? Sheet{magic, 100, 4, 7}
                                            : id >= 72 ? Sheet{ruins, 72, 4, 7}
                                            : id >= 60 ? Sheet{mutations, 60, 3, 3}
                                            : id >= 56 ? Sheet{spirits, 56, 2, 2}
                                            : id >= 36 ? Sheet{bosses, 36, 5, 4}
                                                       : Sheet{atlas, 0, 4, 4};
        const int w = sheet.width() / cols, h = sheet.height() / rows;
        const int slot = id - first;
        const QRect src((slot % cols) * w, (slot / cols) * h, w, h);
        const QRectF target(x - size / 2, y - size / 2, size, size);
        // Keep rotating vines and growing bursts out of the pose cache.
        if (!flip && (id < 56 || (id >= 114 && id <= 117) || id == 127))
            return drawCached(-1 - id, sheet, src, target);
        if (!flip)
            return p->drawImage(target, sheet, src);
        p->save();
        p->translate(x * 2, 0);
        p->scale(-1, 1);
        p->drawImage(target, sheet, src);
        p->restore();
    }
    Q_INVOKABLE void text(double x, double y, QString label, int size, QString ink, QString align, bool bold,
                          double width = 0, bool serif = false) {
        const int style = size * 4 + 2 * serif + bold;
        static QHash<int, QFont> fonts;
        if (!fonts.contains(style)) {
            QFont font(serif ? "serif" : "sans-serif");
            font.setPixelSize(size);
            font.setBold(bold);
            fonts.insert(style, font);
        }
        const auto &font = fonts[style];
        p->setFont(font);
        p->setPen(color(ink));
        if (width > 0 && align == "wrap") {
            p->drawText(QRectF(x, y, width, 200), Qt::TextWordWrap | Qt::AlignLeft | Qt::AlignTop, label);
            return;
        }
        // Most labels recur every frame. Reuse their glyph layout across
        // hover colours and keep a hard limit for changing prices and scores.
        struct Label {
            QStaticText text;
            double advance, halfHeight;
        };
        using Key = QPair<QString, QPair<int, double>>;
        static QCache<Key, Label> layouts(512);
        const Key key{label, {style, width}};
        auto *layout = layouts.object(key);
        if (!layout) {
            const QFontMetricsF metrics(font);
            if (width > 0)
                label = metrics.elidedText(label, Qt::ElideRight, width);
            layout = new Label{QStaticText(label), metrics.horizontalAdvance(label), metrics.height() / 2};
            layout->text.setTextFormat(Qt::PlainText);
            layouts.insert(key, layout);
        }
        if (align == "center")
            x -= layout->advance / 2;
        if (align == "right")
            x -= layout->advance;
        p->drawStaticText(QPointF(x, y - layout->halfHeight), layout->text);
    }
};

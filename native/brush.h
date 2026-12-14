#pragma once

#include <QJSEngine>
#include <QPainter>
#include <QtMath>

// Game coordinates are always in the artwork's 1672 by 941 frame. Only the
// live layer is painted every frame. The board and trail keep their own cache.
class Brush : public QObject {
    Q_OBJECT
    QImage atlas;
    QImage image;
    QPainter cache;
    QPainter *p = nullptr;

    static QColor color(const QString &hex) {
        // The shared palette uses RRGGBBAA, while Qt expects AARRGGBB.
        if (hex.size() == 9)
            return QColor("#" + hex.right(2) + hex.mid(1, 6));
        return QColor(hex);
    }

public:
    explicit Brush(const QImage &sprites, bool cached = false) : atlas(sprites) {
        if (cached) {
            image = QImage(1672, 941, QImage::Format_ARGB32_Premultiplied);
            image.fill(Qt::transparent);
            cache.begin(&image);
            bind(&cache);
        }
    }
    void bind(QPainter *target) {
        p = target;
        if (p)
            p->setRenderHints(QPainter::Antialiasing | QPainter::SmoothPixmapTransform);
    }
    Q_INVOKABLE void clear() {
        if (image.isNull())
            return;
        p->save();
        p->setCompositionMode(QPainter::CompositionMode_Clear);
        p->fillRect(image.rect(), Qt::transparent);
        p->restore();
    }
    Q_INVOKABLE void overlay(Brush *layer) { p->drawImage(0, 0, layer->image); }
    Q_INVOKABLE void save() { p->save(); }
    Q_INVOKABLE void restore() { p->restore(); }
    Q_INVOKABLE void translate(double x, double y) { p->translate(x, y); }
    Q_INVOKABLE void rotate(double radians) { p->rotate(qRadiansToDegrees(radians)); }
    Q_INVOKABLE void opacity(double value) { p->setOpacity(value); }
    Q_INVOKABLE void rect(double x, double y, double w, double h, QString fill) {
        p->fillRect(QRectF(x, y, w, h), color(fill));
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
    Q_INVOKABLE void nest(double x, double y, double width) {
        static const QImage moth(":/nest.webp");
        p->drawImage(QRectF(x - width / 2, y - width / 3, width, width * 2 / 3), moth);
    }
    Q_INVOKABLE void sprite(int id, double x, double y, double size, bool flip = false) {
        static const QImage towers(":/towers.webp");
        static const QImage enemies(":/enemies.webp");
        static const QImage mutations(":/mutations.webp");
        static const QImage spirits(":/spirits.webp");
        static const QImage bosses(":/boss-levels.webp");
        struct Sheet {
            const QImage &image;
            int first, cols;
        };
        const auto [sheet, first, cols] = id >= 60 ? Sheet{mutations, 60, 3}
                                         : id >= 56 ? Sheet{spirits, 56, 2}
                                         : id >= 36 ? Sheet{bosses, 36, 5}
                                         : id >= 20 ? Sheet{enemies, 20, 4}
                                         : id >= 16 ? Sheet{towers, 16, 2}
                                                    : Sheet{atlas, 0, 4};
        const int w = sheet.width() / cols;
        id -= first;
        p->save();
        p->translate(x, y);
        if (flip)
            p->scale(-1, 1);
        p->drawImage(QRectF(-size / 2, -size / 2, size, size), sheet,
                     QRectF((id % cols) * w, (id / cols) * w, w, w));
        p->restore();
    }
    Q_INVOKABLE void text(double x, double y, QString label, int size, QString ink, QString align, bool bold,
                          double width = 0, bool serif = false) {
        QFont font(serif ? "serif" : "sans-serif");
        font.setPixelSize(size);
        font.setBold(bold);
        p->setFont(font);
        p->setPen(color(ink));
        const QFontMetricsF metrics(font);
        if (width > 0 && align == "wrap") {
            p->drawText(QRectF(x, y, width, 200), Qt::TextWordWrap | Qt::AlignLeft | Qt::AlignTop, label);
            return;
        }
        if (width > 0)
            label = metrics.elidedText(label, Qt::ElideRight, width);
        if (align == "center")
            x -= metrics.horizontalAdvance(label) / 2;
        if (align == "right")
            x -= metrics.horizontalAdvance(label);
        p->drawText(QPointF(x, y + (metrics.ascent() - metrics.descent()) / 2), label);
    }
};

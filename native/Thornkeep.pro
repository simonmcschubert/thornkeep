QT += widgets qml multimedia
CONFIG += c++17
# Avoid copy relocations against protected symbols in newer Arch Qt builds.
QMAKE_CXXFLAGS += -fPIC
TARGET = Thornkeep
SOURCES = main.cpp
HEADERS = brush.h
RESOURCES = resources.qrc
isEmpty(REVISION): REVISION = development
DEFINES += REVISION=\\\"$$REVISION\\\"

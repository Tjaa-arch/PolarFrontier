# PolarFrontier

Кроссплатформенная RTS «Полярный рубеж» (**Android + ПК**, `ru.polarfrontier.rts`, v2.2) с общим исходным кодом и совместной сетевой игрой (до 4 участников + боты ИИ).

## Единая структура проекта
Обе платформы используют общую папку [`PolarFrontier/web/`](PolarFrontier/web/), поэтому любые изменения в игре автоматически попадают и в Android-версию, и в ПК-версию:

- `PolarFrontier/web/` — общая игровая логика, рендер, шейдеры, адаптивный интерфейс и сетевой код.
- `PolarFrontier/android/` — Android-оболочка (`GameActivity`, `PolarLAN`) и сборка APK (`build.ps1` / `build.sh`).
- `PolarFrontier/pc/` — ПК-оболочка (`PolarFrontierPC.java`, `build_pc.ps1`, `PolarFrontier-PC.cmd`, `run.sh`) с локальным HTTP-сервером и TCP-мостом, полностью совместимым с Android `PolarLAN` (порт `34719`).
- `build_all.ps1` — одновременная сборка Android APK и ПК-версии одной командой.
- `.github/workflows/build.yml` — автоматическая сборка артефактов для **ПК** и **Android** в GitHub Actions при каждом обновлении ветки `main`.

## Быстрый старт
- **ПК (Windows):** запустите `PolarFrontier-PC.cmd` (требуется Java 11+).
- **ПК (macOS / Linux):** выполните `./PolarFrontier/pc/run.sh`.
- **Сборка обеих платформ (Windows):** `powershell -ExecutionPolicy Bypass -File build_all.ps1`.

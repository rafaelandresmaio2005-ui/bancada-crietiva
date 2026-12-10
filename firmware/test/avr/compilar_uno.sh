#!/bin/bash
# criETiva — compila o firmware para o Arduino Uno como o Arduino IDE o compila (núcleo Arduino AVR,
# avr-gcc, -Os e LTO), sem o Arduino IDE. Usado pelo teste no simulador (teste_uno.js).
# Precisa de: sudo apt install gcc-avr avr-libc binutils-avr arduino-core-avr   (Ubuntu/Debian)
# Uso: test/avr/compilar_uno.sh [pasta de saída]     (por defeito test/avr/build)
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
SRC="$AQUI/../../src"
OUT="${1:-$AQUI/build}"
P="${ARDUINO_AVR:-/usr/share/arduino/hardware/arduino/avr}"
CORE=$P/cores/arduino; VAR=$P/variants/standard
[ -f "$CORE/Arduino.h" ] || { echo "falta o núcleo Arduino AVR em $P (apt install arduino-core-avr)"; exit 2; }
DEFS="-mmcu=atmega328p -DF_CPU=16000000L -DARDUINO=10819 -DARDUINO_AVR_UNO -DARDUINO_ARCH_AVR"
INC="-I$CORE -I$VAR"
CF="-c -g -Os -std=gnu11 -ffunction-sections -fdata-sections -flto -fno-fat-lto-objects"
XF="-c -g -Os -std=gnu++11 -fpermissive -fno-exceptions -ffunction-sections -fdata-sections -fno-threadsafe-statics -Wno-error=narrowing -flto"
rm -rf "$OUT"; mkdir -p "$OUT/core" "$OUT/fw"
for f in "$CORE"/*.c; do avr-gcc $CF -w $DEFS $INC "$f" -o "$OUT/core/$(basename "$f").o"; done
for f in "$CORE"/*.cpp; do avr-g++ $XF -w $DEFS $INC "$f" -o "$OUT/core/$(basename "$f").o"; done
for f in "$CORE"/*.S; do avr-gcc -c -g -x assembler-with-cpp -flto $DEFS $INC "$f" -o "$OUT/core/$(basename "$f").o"; done
avr-gcc-ar rcs "$OUT/core.a" "$OUT"/core/*.o
# o firmware com os avisos todos ligados e a placa escolhida como no Arduino IDE (sem -DBOARD_...)
for f in "$SRC"/*.c; do avr-gcc $CF -Wall -Wextra -Werror $DEFS $INC "$f" -o "$OUT/fw/$(basename "$f").o"; done
for f in "$SRC"/*.cpp; do avr-g++ $XF -Wall -Wextra -Werror $DEFS $INC "$f" -o "$OUT/fw/$(basename "$f").o"; done
avr-gcc -w -Os -g -flto -fuse-linker-plugin -Wl,--gc-sections -mmcu=atmega328p -o "$OUT/firmware.elf" "$OUT"/fw/*.o "$OUT/core.a" -lm
avr-objcopy -O ihex -R .eeprom "$OUT/firmware.elf" "$OUT/firmware.hex"
avr-size "$OUT/firmware.elf" | awk 'NR == 2 { printf "firmware para o Arduino Uno: %d B de flash (de 32 256 B) e %d B de RAM estática (de 2048 B)\n", $1 + $2, $2 + $3 }'

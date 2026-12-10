/* criETiva — escolha da placa: -DBOARD_... no platformio.ini; no Arduino IDE, um ATmega328P sem placa
 * definida é um Arduino Uno ou Nano normal (ver config.h). */
#ifndef CRIETIVA_BOARD_H
#define CRIETIVA_BOARD_H

#include "../config.h"

#if defined(BOARD_ESP32_DEVKIT)
#  include "board_esp32_devkit.h"
#elif defined(BOARD_CRIETIVA_MCU)
#  include "board_crietiva_mcu.h"
#elif defined(BOARD_ARDUINO_UNO)
#  include "board_arduino_uno.h"
#else
#  error "Placa não definida: no PlatformIO usa -DBOARD_ESP32_DEVKIT, -DBOARD_CRIETIVA_MCU ou -DBOARD_ARDUINO_UNO (ver platformio.ini); no Arduino IDE escolhe a placa Arduino Uno ou Nano"
#endif

#endif

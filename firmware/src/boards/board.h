/* criETiva — escolha da placa (definida no platformio.ini com -DBOARD_...). */
#ifndef CRIETIVA_BOARD_H
#define CRIETIVA_BOARD_H

#if defined(BOARD_ESP32_DEVKIT)
#  include "board_esp32_devkit.h"
#elif defined(BOARD_CRIETIVA_MCU)
#  include "board_crietiva_mcu.h"
#else
#  error "Placa não definida: usa -DBOARD_ESP32_DEVKIT ou -DBOARD_CRIETIVA_MCU (ver platformio.ini)"
#endif

#endif

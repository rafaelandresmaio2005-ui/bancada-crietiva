/* criETiva — ponto de entrada portátil do firmware do bloco MCU. */
#ifndef CRIETIVA_FW_H
#define CRIETIVA_FW_H

#ifdef __cplusplus
extern "C" {
#endif

void fw_setup(void);
void fw_loop(void);

#ifdef __cplusplus
}
#endif
#endif

# Compila o firmware para o PC (testes). Uso: make && node ../run_tests.js
#   make STORE=eeprom   o mesmo, com o programa guardado numa EEPROM simulada (como no Arduino Uno/Nano):
#                       cria fw_host_eeprom; node ../run_tests.js eeprom
SRC = ../../src
CFLAGS = -std=c99 -O2 -Wall -Wextra -Werror -I$(SRC) -Wno-unused-parameter
SRCS = $(SRC)/vm.c $(SRC)/proto.c $(SRC)/fw.c hal_host.c main_host.c
DEPS = $(SRCS) $(SRC)/store_eeprom.c $(wildcard $(SRC)/*.h)

ifeq ($(STORE),eeprom)
fw_host_eeprom: $(DEPS)
	$(CC) $(CFLAGS) -DCET_STORE_EEPROM -o $@ $(SRCS) $(SRC)/store_eeprom.c -lm
endif

fw_host: $(DEPS)
	$(CC) $(CFLAGS) -o $@ $(SRCS) -lm
clean:
	rm -f fw_host fw_host_eeprom

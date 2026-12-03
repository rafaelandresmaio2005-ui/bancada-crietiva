# Compila o firmware para o PC (testes). Uso: make && node ../run_tests.js
SRC = ../../src
CFLAGS = -std=c99 -O2 -Wall -Wextra -Werror -I$(SRC) -Wno-unused-parameter
fw_host: $(SRC)/vm.c $(SRC)/proto.c $(SRC)/fw.c hal_host.c main_host.c $(wildcard $(SRC)/*.h)
	$(CC) $(CFLAGS) -o $@ $(SRC)/vm.c $(SRC)/proto.c $(SRC)/fw.c hal_host.c main_host.c -lm
clean:
	rm -f fw_host

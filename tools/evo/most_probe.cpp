// SPDX-License-Identifier: GPL-3.0-only
// observe the DME's MOST device-control stream over an SSH session
#include "most/client.hpp"

#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

namespace {

volatile sig_atomic_t stopping = 0;

void stop(int) { stopping = 1; }

void message(const nbt::most::View&, nbt::most::MsgClass, void*) {}

bool catchSignals() {
    struct sigaction action;
    memset(&action, 0, sizeof(action));
    action.sa_handler = &stop;
    return !sigemptyset(&action.sa_mask) && !sigaction(SIGINT, &action, NULL) &&
           !sigaction(SIGTERM, &action, NULL);
}

} // namespace

int main(int argc, char** argv) {
    const bool raw = argc == 2 && !strcmp(argv[1], "--raw");
    if (argc > 2 || (argc == 2 && !raw)) {
        fprintf(stderr, "usage: nbt_most_probe [--raw]\n");
        return 2;
    }
    if (!catchSignals()) return 1;
    setbuf(stdout, NULL);  // SSH stdout is a pipe, but link/raw diagnostics must be immediate.

    nbt::most::Client client;
    client.setRawLog(raw);
    if (!client.addDevCtrl(0x06F0) || !client.setTap(&message, NULL) ||
        !client.start("NBT_MOST_PROBE")) {
        fprintf(stderr, "nbt_most_probe: MOST/DSI startup failed\n");
        return 3;
    }

    printf("nbt_most_probe: observing DME 06/F0; Ctrl-C stops; raw=%s\n", raw ? "on" : "off");
    while (!stopping) {
        sleep(10);
        client.logHealth();
        fflush(stdout);
    }
    printf("nbt_most_probe: stopping\n");
    fflush(stdout);
    _exit(0);
}

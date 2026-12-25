// Local replay of one palette call captured from the running WASM adapter.
// Read and write host-endian binary arrays. Only time the Blood entry point.
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#include "tonal.h"

static double milliseconds(void) {
  struct timespec ts;
  if (clock_gettime(CLOCK_MONOTONIC, &ts) != 0) exit(2);
  return ts.tv_sec * 1000.0 + ts.tv_nsec / 1000000.0;
}

int main(void) {
  uint32_t args[5];
  double delta;
  if (fread(args, sizeof(uint32_t), 5, stdin) != 5 ||
      fread(&delta, sizeof(double), 1, stdin) != 1) return 2;
  const size_t n = args[0], slots = args[1], len = args[2];
  if (n > 65536 || slots != 25 || len > 65536) return 2;
  double *src = calloc(n, sizeof(double));
  double *out = calloc(len, sizeof(double));
  double targets[25];
  if (!src || !out || fread(src, sizeof(double), n, stdin) != n ||
      fread(targets, sizeof(double), slots, stdin) != slots) return 2;
  if (blood_thread_enter() != 0) return 3;
  double times[45];
  for (int i = -15; i < 45; i++) {
    double start = milliseconds();
    uint32_t ok = palette(src, n, targets, slots, out, len, args[3], args[4], delta);
    int trap = blood_last_trap_code();
    double elapsed = milliseconds() - start;
    if (trap || ok != 1) {
      fprintf(stderr, "Blood status %u, trap %d\n", ok, trap);
      return 4;
    }
    if (i >= 0) times[i] = elapsed;
  }
  blood_thread_leave();
  if (fwrite(times, sizeof(double), 45, stdout) != 45 ||
      fwrite(out, sizeof(double), len, stdout) != len) return 5;
  free(src);
  free(out);
  return 0;
}

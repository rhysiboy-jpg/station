// Stands in for Valve's library in tests (#402), with the few calls steam.ts makes. FakeSteam_Set names a file to write
// down what it's asked in, and whether to refuse as if Steam weren't running. The overlay opens after 20 rounds of
// messages and closes after 40.
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct { int32_t user, kind; uint8_t *data; int32_t size; } Message;
static Message queue[16];
static int first, last, rounds, held;
static bool received;
static int utils, stats;
static char path[1024];
static bool refuses;
void FakeSteam_Set(const char *log, bool refuse) { snprintf(path, sizeof path, "%s", log); refuses = refuse; }

static void note(const char *what, const char *name) {
  FILE *f = *path ? fopen(path, "a") : NULL;
  if (f) { fprintf(f, "%s%s%s\n", what, *name ? " " : "", name); fclose(f); }
}
static void send(int kind, const void *data, int size) {
  Message *m = &queue[last++ % 16];
  *m = (Message){1, kind, malloc(size), size};
  memcpy(m->data, data, size);
}
int SteamAPI_InitFlat(char *problem) {
  if (refuses) { strcpy(problem, "Cannot create IPC pipe"); return 2; }
  note("init", "");
  return 0;
}
void SteamAPI_Shutdown(void) { note("shutdown", ""); }
void SteamAPI_ManualDispatch_Init(void) {}
int32_t SteamAPI_GetHSteamPipe(void) { return 7; }
void *SteamAPI_SteamUtils_v010(void) { return &utils; }
void *SteamAPI_SteamUserStats_v012(void) { return &stats; }
uint32_t SteamAPI_ISteamUtils_GetAppID(void *u) { return u == &utils ? 480 : 0; }
bool SteamAPI_ISteamUtils_IsOverlayEnabled(void *u) { return u == &utils && rounds > 5; }
bool SteamAPI_ISteamUserStats_RequestCurrentStats(void *s) {
  struct { uint64_t game; int32_t result; uint64_t player; } data = {480, 1, 1};
  send(1101, &data, sizeof data);
  return s == &stats;
}
bool SteamAPI_ISteamUserStats_SetAchievement(void *s, const char *name) { note("set", name); return received && s == &stats; }
bool SteamAPI_ISteamUserStats_ClearAchievement(void *s, const char *name) { note("clear", name); return received && s == &stats; }
bool SteamAPI_ISteamUserStats_StoreStats(void *s) {
  char data[152] = {0};
  send(1103, data, sizeof data);
  return s == &stats;
}
void SteamAPI_ManualDispatch_RunFrame(int32_t pipe) {
  if (pipe != 7) return;
  rounds++;
  struct { uint8_t active; bool byPlayer; uint32_t app, process; } data = {rounds == 20, true, 480, 1};
  if (rounds == 20 || rounds == 40) send(331, &data, sizeof data);
}
bool SteamAPI_ManualDispatch_GetNextCallback(int32_t pipe, Message *m) {
  if (pipe != 7 || held || first == last) return false;
  *m = queue[first % 16];
  held = 1;
  if (m->kind == 1101) received = true;
  return true;
}
void SteamAPI_ManualDispatch_FreeLastCallback(int32_t pipe) {
  (void)pipe;
  // Spoiled before it goes, so reading it too late shows.
  memset(queue[first % 16].data, 0xee, queue[first % 16].size);
  free(queue[first++ % 16].data);
  held = 0;
}

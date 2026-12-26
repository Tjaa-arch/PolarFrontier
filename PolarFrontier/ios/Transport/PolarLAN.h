#ifndef POLAR_LAN_H
#define POLAR_LAN_H

#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

// One handle per web view. Call this API serially, e.g. from the main queue.
// A separate I/O thread handles TCP, including heartbeats while the lobby is idle.
typedef struct PFLan PFLan;
PFLan *pf_create(void);
void pf_destroy(PFLan *room);
void pf_host(PFLan *room);
void pf_join(PFLan *room, const char *ip);
void pf_lock(PFLan *room);
void pf_send(PFLan *room, int to, const char *data);
void pf_send_bytes(PFLan *room, int to, const char *data, size_t length);
void pf_close(PFLan *room);

// A UTF-8 JSON array as in PolarLAN.java. Copy before the next poll/destroy.
const char *pf_poll(PFLan *room);

#ifdef __cplusplus
}
#endif

#endif

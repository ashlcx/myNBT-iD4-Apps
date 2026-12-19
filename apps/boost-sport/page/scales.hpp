// SPDX-License-Identifier: GPL-3.0-only
// parse the two installed display ranges
#ifndef APPS_BOOST_SPORT_PAGE_SCALES_HPP
#define APPS_BOOST_SPORT_PAGE_SCALES_HPP

#include <string.h>

namespace sport_config {
inline bool number(const char*& p, const char* end, const char* key, unsigned& result) {
    const size_t n = strlen(key);
    if (size_t(end - p) <= n || memcmp(p, key, n)) return false;
    p += n;
    if (*p == '0') return false;
    unsigned value = 0;
    while (p < end && *p >= '0' && *p <= '9') {
        value = value * 10 + unsigned(*p++ - '0');
        if (value > 9999) return false;
    }
    if (p < end && *p == '\r') ++p;
    if (!value || p >= end || *p++ != '\n') return false;
    result = value;
    return true;
}

inline bool parse(const char* line, size_t count, unsigned& rpm, unsigned& nm) {
    if (!line || !count || count > 32) return false;
    const char* end = line + count;
    unsigned r = 0, t = 0;
    if (!number(line, end, "rpm=", r) || !number(line, end, "nm=", t) || line != end) return false;
    rpm = r;
    nm = t;
    return true;
}
}
#endif

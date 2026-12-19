// SPDX-License-Identifier: GPL-3.0-only
// draw the dual-axis curves and live operating markers
#include "apps/boost-sport/screens/power/chart.h"
#include <stdio.h>
#include <string.h>

static const PowerColor torque = {78, 196, 255, 255}, power = {255, 170, 77, 255};
static const PowerColor gray = {178, 191, 212, 78}, white = {234, 237, 243, 255};

static int speed_x(const PowerState *s, unsigned rpm)
{
    unsigned range = s->rpm_limit - POWER_MIN_RPM;
    return LEFT + ((rpm - POWER_MIN_RPM) * (RIGHT - LEFT) + range / 2) / range;
}

static int value_y(int value, int limit)
{
    return BOTTOM - (value * (BOTTOM - TOP) + limit / 2) / limit;
}

static void marker(unsigned char *p, int x, int y, PowerColor c, int ring)
{
    int dx, dy;
    y = y < TOP ? TOP : y > BOTTOM ? BOTTOM : y;
    for (dy = -5; dy <= 5; ++dy) {
        for (dx = -5; dx <= 5; ++dx) {
            int r2 = dx * dx + dy * dy;
            if (r2 > 29 || (ring && r2 < 9) ||
                x + dx < LEFT || x + dx > RIGHT || y + dy < TOP || y + dy > BOTTOM)
                continue;
            power_ink(p, x + dx, y + dy, c, r2 > 19 || (ring && r2 < 13) ? 128 : 255);
        }
    }
}

PowerPoint power_peak(const PowerPoint *curve)
{
    PowerPoint peak = {0, 0};
    unsigned i;
    for (i = 0; i < POWER_BINS; ++i)
        if (curve[i].rpm && (!peak.rpm || curve[i].value > peak.value))
            peak = curve[i];
    return peak;
}

static void axes(unsigned char *p, const PowerState *s)
{
    char text[12];
    unsigned rpm, i;
    int y, x;
    for (i = 0; i <= 5; ++i) {
        y = BOTTOM - (BOTTOM - TOP) * i / 5;
        snprintf(text, sizeof text, "%u", s->nm_limit * i / 5);
        power_caption(p, text, LEFT - 8 - (int)strlen(text) * TEXT_W, y);
        snprintf(text, sizeof text, "%u", s->ps_limit * i / 5);
        power_caption(p, text, RIGHT + 7, y);
    }
    for (rpm = POWER_MIN_RPM; rpm <= s->rpm_limit; rpm += 1000) {
        x = speed_x(s, rpm);
        for (y = TOP; y <= BOTTOM; y += 4)
            power_ink(p, x, y, gray, 135);
        for (y = BOTTOM + 1; y <= BOTTOM + 5; ++y)
            power_ink(p, x, y, gray, 255);
        snprintf(text, sizeof text, "%u", rpm);
        power_caption(p, text, x - 2 * TEXT_W, BOTTOM + 16);
    }
}

static void trace(unsigned char *p, const PowerState *s, const PowerPoint *points,
                  int limit, PowerColor color, int dashed)
{
    unsigned i;
    PowerPoint previous = {0, 0};
    if (dashed)
        color.a = 166;
    for (i = 0; i < POWER_BINS; ++i) {
        PowerPoint point = points[i];
        int x, y;
        if (!point.rpm)
            continue;
        x = speed_x(s, point.rpm);
        y = value_y(point.value, limit);
        if (previous.rpm && point.rpm - previous.rpm <= POWER_LINK_RPM)
            power_line(p, speed_x(s, previous.rpm), value_y(previous.value, limit), x, y, color, dashed);
        if (y >= TOP && y <= BOTTOM)
            power_ink(p, x, y, color, 255);
        previous = point;
    }
    if (!dashed) {
        PowerPoint peak = power_peak(points);
        if (peak.rpm)
            marker(p, speed_x(s, peak.rpm), value_y(peak.value, limit), color, 0);
    }
}

void power_chart(unsigned char *p, const PowerState *s, const PowerCurve *curve)
{
    axes(p, s);
    if (s->complete && (s->active || memcmp(&s->last, &s->best, sizeof s->last))) {
        unsigned i;
        trace(p, s, s->best.nm, s->nm_limit, torque, 1);
        trace(p, s, s->best.ps, s->ps_limit, power, 1);
        for (i = 271; i <= 291; ++i)
            if ((i - 271) % 9 < 5)
                power_ink(p, i, 347, white, 180);
    }
    trace(p, s, curve->nm, s->nm_limit, torque, 0);
    trace(p, s, curve->ps, s->ps_limit, power, 0);
    if (s->live_ps && s->rpm >= POWER_MIN_RPM && s->rpm <= (int)s->rpm_limit && s->nm >= 0) {
        int x = speed_x(s, s->rpm), y;
        for (y = TOP; y <= BOTTOM; y += 3)
            power_ink(p, x, y, white, 92);
        marker(p, x, value_y(s->nm, s->nm_limit), torque, 1);
        marker(p, x, value_y(s->ps, s->ps_limit), power, 1);
    }
}

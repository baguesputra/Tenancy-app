import { router } from "@inertiajs/react";
import { useEffect, useMemo, useState } from "react";
import useCan from "@/hooks/useCan";
import CalendarToolbar from "./Calendar/CalendarToolbar";
import MonthGrid from "./Calendar/MonthGrid";
import WeekGrid from "./Calendar/WeekGrid";
import AgendaLedger from "./Calendar/AgendaLedger";
import BoardView from "./Calendar/BoardView";
import DayInspector from "./Calendar/DayInspector";
import DaySheet from "./Calendar/DaySheet";
import {
    CONTRACT_TYPES,
    LEGEND_GROUPS,
    PERMIT_SUBFILTERS,
    PERMIT_TYPES,
    SIDAK_TYPES,
    dayKey,
    isHolidayEvent,
    isLooEvent,
    monthCells,
    shiftDay,
    weekDatesFor,
    weekEventSegments,
} from "./Calendar/calendarMeta";

const VALID_VIEWS = new Set(["month", "week", "agenda", "board"]);

function parseInitialFilter() {
    if (typeof window === "undefined") {
        return { domain: "all", permitSub: "all_permits" };
    }
    const raw = new URLSearchParams(window.location.search).get("jenis");
    if (!raw || raw === "all") return { domain: "all", permitSub: "all_permits" };
    if (raw === "permits") return { domain: "permits", permitSub: "all_permits" };
    if (PERMIT_TYPES.includes(raw)) return { domain: "permits", permitSub: raw };
    if (raw === "sidak") return { domain: "sidak", permitSub: "all_permits" };
    if (raw === "contracts") return { domain: "contracts", permitSub: "all_permits" };
    if (raw === "loo") return { domain: "loo", permitSub: "all_permits" };
    return { domain: "all", permitSub: "all_permits" };
}

export default function EventCalendar({
    calendar = { month: "", events: [] },
}) {
    const { can } = useCan();
    const canViewLoo = can("loos.view");
    const canCreatePermit = can("permits.create");
    const canManageSidak = can("sidak.manage");

    const initialFilter = useMemo(() => parseInitialFilter(), []);

    const [view, setView] = useState(() => {
        if (typeof window === "undefined") return "month";
        const v = new URLSearchParams(window.location.search).get("view");
        return VALID_VIEWS.has(v) ? v : "month";
    });
    const [domain, setDomain] = useState(initialFilter.domain);
    const [permitSub, setPermitSub] = useState(initialFilter.permitSub);
    const [onlyUrgent, setOnlyUrgent] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [showLoo, setShowLoo] = useState(() => {
        if (initialFilter.domain === "loo") return true;
        if (typeof window === "undefined") return false;
        return localStorage.getItem("cal-show-loo") === "1";
    });
    const [showCancelled, setShowCancelled] = useState(false);
    const [legendOpen, setLegendOpen] = useState(false);

    const [selected, setSelected] = useState(() => dayKey(new Date()));
    const [sheetOpen, setSheetOpen] = useState(false);
    const [navLoading, setNavLoading] = useState(false);

    useEffect(() => {
        const isCalendarVisit = (e) => e.detail.visit?.only?.includes("calendar");
        const offs = [
            router.on("start", (e) => {
                if (isCalendarVisit(e)) setNavLoading(true);
            }),
            router.on("finish", (e) => {
                if (isCalendarVisit(e)) setNavLoading(false);
            }),
            router.on("networkError", () => setNavLoading(false)),
            router.on("httpException", () => setNavLoading(false)),
        ];
        return () => offs.forEach((off) => off());
    }, []);

    const [y, m] = (calendar.month || "").split("-").map(Number);
    const year = y || new Date().getFullYear();
    const monthIdx = (m || new Date().getMonth() + 1) - 1;
    const viewedMonthKey = `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
    const todayKey = dayKey(new Date());
    const currentMonthKey = todayKey.slice(0, 7);

    const allEvents = useMemo(
        () => (Array.isArray(calendar.events) ? calendar.events : []),
        [calendar.events],
    );

    const holidaysByDay = useMemo(() => {
        const map = {};
        for (const e of allEvents) {
            if (!isHolidayEvent(e) || !e.start) continue;
            (map[e.start] ??= []).push(e);
        }
        return map;
    }, [allEvents]);

    const operationalBase = useMemo(
        () => allEvents.filter((e) => !isHolidayEvent(e)),
        [allEvents],
    );

    const { looCount, cancelledCount, layerEvents } = useMemo(() => {
        let loo = 0;
        let cancelled = 0;
        const active = [];

        for (const e of operationalBase) {
            const isLoo = isLooEvent(e);
            const isCancelled = Boolean(e.is_cancelled);

            if (isLoo && (showCancelled || !isCancelled)) loo += 1;
            if (isCancelled && (showLoo || !isLoo)) cancelled += 1;

            if ((showLoo || !isLoo) && (showCancelled || !isCancelled)) {
                active.push(e);
            }
        }

        return { looCount: loo, cancelledCount: cancelled, layerEvents: active };
    }, [operationalBase, showLoo, showCancelled]);

    const { domainCounts, permitSubCounts, urgentCount, activeLegendGroups } = useMemo(() => {
        const dCounts = { all: layerEvents.length, permits: 0, sidak: 0, contracts: 0, loo: 0 };
        const pCounts = { all_permits: 0, permit: 0, pameran: 0, kegiatan: 0, parkir: 0, customer: 0 };
        let urgent = 0;
        const seenTypes = new Set();

        for (const e of layerEvents) {
            seenTypes.add(e.type);
            if (e.urgent) urgent += 1;
            if (PERMIT_TYPES.includes(e.type)) {
                dCounts.permits += 1;
                pCounts.all_permits += 1;
                pCounts[e.type] = (pCounts[e.type] ?? 0) + 1;
            } else if (SIDAK_TYPES.includes(e.type)) {
                dCounts.sidak += 1;
            } else if (CONTRACT_TYPES.includes(e.type)) {
                dCounts.contracts += 1;
            } else if (isLooEvent(e)) {
                dCounts.loo += 1;
            }
        }

        const legend = LEGEND_GROUPS.filter((g) => g.types.some((t) => seenTypes.has(t)));

        return {
            domainCounts: dCounts,
            permitSubCounts: pCounts,
            urgentCount: urgent,
            activeLegendGroups: legend,
        };
    }, [layerEvents]);

    const events = useMemo(() => {
        const needle = searchQuery.trim().toLowerCase();

        return layerEvents.filter((e) => {
            if (onlyUrgent && !e.urgent) return false;

            if (domain === "permits") {
                if (!PERMIT_TYPES.includes(e.type)) return false;
                if (permitSub !== "all_permits" && e.type !== permitSub) return false;
            } else if (domain === "sidak") {
                if (!SIDAK_TYPES.includes(e.type)) return false;
            } else if (domain === "contracts") {
                if (!CONTRACT_TYPES.includes(e.type)) return false;
            } else if (domain === "loo") {
                if (!isLooEvent(e)) return false;
            }

            if (needle) {
                const hay = [e.title, e.display_title, e.doc_number, e.unit_label]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();
                if (!hay.includes(needle)) return false;
            }

            return true;
        });
    }, [layerEvents, domain, permitSub, onlyUrgent, searchQuery]);

    const byDay = useMemo(() => {
        const map = {};
        events.forEach((e) => {
            const s = e.start;
            const en = e.end || e.start;
            if (!s) return;
            let d = new Date(`${s}T00:00:00`);
            const endD = new Date(`${en}T00:00:00`);
            for (; d <= endD; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
                const k = dayKey(d);
                const seg = s === en ? "single" : k === s ? "start" : k === en ? "end" : "middle";
                (map[k] ??= []).push({ e, seg });
            }
        });
        Object.values(map).forEach((list) =>
            list.sort(
                (a, b) =>
                    (b.e.urgent ? 1 : 0) - (a.e.urgent ? 1 : 0) ||
                    a.e.start.localeCompare(b.e.start),
            ),
        );
        return map;
    }, [events]);

    const cells = useMemo(() => monthCells(year, monthIdx), [year, monthIdx]);
    const weeks = useMemo(
        () => Array.from({ length: Math.ceil(cells.length / 7) }, (_, i) => cells.slice(i * 7, i * 7 + 7)),
        [cells],
    );
    const weekSegments = useMemo(
        () => weeks.map((week) => weekEventSegments(week, events, 2)),
        [weeks, events],
    );

    const weekDates = useMemo(() => weekDatesFor(selected), [selected]);
    const weekRangeLabel = useMemo(() => {
        const first = weekDates[0];
        const last = weekDates[6];
        const sameMonth = first.getMonth() === last.getMonth();
        const startText = first.toLocaleDateString("id-ID", {
            day: "numeric",
            month: sameMonth ? undefined : "short",
        });
        const endText = last.toLocaleDateString("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
        });
        return `${startText} – ${endText}`;
    }, [weekDates]);

    const selectedEvents = useMemo(
        () => (byDay[selected] ?? []).map((x) => x.e),
        [byDay, selected],
    );
    const selectedHolidays = holidaysByDay[selected] ?? [];
    const selectedEventIds = useMemo(
        () => new Set(selectedEvents.map((e) => e.id)),
        [selectedEvents],
    );

    const cellAriaLabels = useMemo(
        () =>
            cells.map((d) =>
                d.toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                }),
            ),
        [cells],
    );

    const rovingIdx = useMemo(() => {
        const sel = cells.findIndex((d) => dayKey(d) === selected);
        if (sel >= 0) return sel;
        const today = cells.findIndex((d) => dayKey(d) === todayKey);
        return today >= 0 ? today : cells.findIndex((d) => d.getMonth() === monthIdx);
    }, [cells, selected, todayKey, monthIdx]);

    const monthLabel = new Date(year, monthIdx, 1).toLocaleDateString("id-ID", {
        month: "long",
        year: "numeric",
    });

    const serializeFilterParam = (dKey, subKey) => {
        if (dKey === "all") return null;
        if (dKey === "permits") return subKey === "all_permits" ? "permits" : subKey;
        return dKey;
    };

    const syncUrl = (nextView, nextDomain, nextSub) => {
        const params = new URLSearchParams(window.location.search);
        if (nextView !== "month") params.set("view", nextView);
        else params.delete("view");

        const jenis = serializeFilterParam(nextDomain, nextSub);
        if (jenis) params.set("jenis", jenis);
        else params.delete("jenis");

        const qs = params.toString();
        window.history.replaceState(
            window.history.state,
            "",
            `${window.location.pathname}${qs ? `?${qs}` : ""}`,
        );
    };

    const visitData = (mm) => {
        const data = { cal_month: mm };
        if (view !== "month") data.view = view;
        const jenis = serializeFilterParam(domain, permitSub);
        if (jenis) data.jenis = jenis;
        if (typeof window !== "undefined") {
            const branchId = new URLSearchParams(window.location.search).get("branch_id");
            if (branchId) data.branch_id = branchId;
        }
        return data;
    };

    const goMonth = (delta, targetSelectedKey = null) => {
        const d = new Date(year, monthIdx + delta, 1);
        const mm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (targetSelectedKey) {
            setSelected(targetSelectedKey);
        } else if (selected.slice(0, 7) !== mm) {
            setSelected(`${mm}-01`);
        }

        router.get("/dashboard", visitData(mm), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            only: ["calendar"],
        });
    };

    const stepDay = (delta) => {
        const nextKey = shiftDay(selected, delta);
        const nextMonth = nextKey.slice(0, 7);
        if (nextMonth !== viewedMonthKey) {
            const [ny, nm] = nextMonth.split("-").map(Number);
            const monthDelta = (ny - year) * 12 + (nm - 1 - monthIdx);
            if (monthDelta !== 0) {
                goMonth(monthDelta, nextKey);
                return;
            }
        }
        setSelected(nextKey);
    };

    const goToday = () => {
        const mm = todayKey.slice(0, 7);
        setSelected(todayKey);
        if (mm !== viewedMonthKey) {
            router.get("/dashboard", visitData(mm), {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ["calendar"],
            });
        }
    };

    const pickMonth = (targetYear, targetIdx) => {
        const delta = (targetYear - year) * 12 + (targetIdx - monthIdx);
        if (delta !== 0) goMonth(delta);
    };

    const handleCellClick = (k, d) => {
        const delta = (d.getFullYear() - year) * 12 + (d.getMonth() - monthIdx);
        if (delta !== 0) {
            goMonth(delta, k);
            return;
        }
        setSelected(k);
        if (window.matchMedia?.("(max-width: 639px)").matches) {
            setSheetOpen(true);
        }
    };

    const handleViewChange = (nextView) => {
        setView(nextView);
        syncUrl(nextView, domain, permitSub);
    };

    const handleDomainChange = (nextDomain) => {
        setOnlyUrgent(false);
        const nextSub = nextDomain === "permits" ? permitSub : "all_permits";
        setDomain(nextDomain);
        setPermitSub(nextSub);
        syncUrl(view, nextDomain, nextSub);
    };

    const handlePermitSubChange = (nextSub) => {
        setOnlyUrgent(false);
        setDomain("permits");
        setPermitSub(nextSub);
        syncUrl(view, "permits", nextSub);
    };

    const handleToggleLoo = () => {
        setShowLoo((prev) => {
            const next = !prev;
            localStorage.setItem("cal-show-loo", next ? "1" : "0");
            if (!next && domain === "loo") {
                setDomain("all");
                syncUrl(view, "all", "all_permits");
            }
            return next;
        });
    };

    const handleSelectLegendGroup = (group) => {
        setOnlyUrgent(false);
        if (group.domain === "loo") {
            setShowLoo(true);
            localStorage.setItem("cal-show-loo", "1");
            setDomain("loo");
            syncUrl(view, "loo", "all_permits");
            return;
        }
        const nextSub = group.sub ?? "all_permits";
        setDomain(group.domain);
        setPermitSub(nextSub);
        syncUrl(view, group.domain, nextSub);
    };

    const resetFilters = () => {
        setDomain("all");
        setPermitSub("all_permits");
        setOnlyUrgent(false);
        setSearchQuery("");
        syncUrl(view, "all", "all_permits");
    };

    const hasActiveFilters = domain !== "all" || onlyUrgent || searchQuery.trim() !== "";

    const boardFilterLabel = useMemo(() => {
        if (onlyUrgent) return "Perlu Perhatian";
        if (domain === "permits" && permitSub !== "all_permits") {
            return PERMIT_SUBFILTERS.find((s) => s.key === permitSub)?.label ?? null;
        }
        if (domain === "sidak") return "Sidak & CAPA";
        if (domain === "contracts") return "Kontrak";
        if (domain === "loo") return "LOO";
        return null;
    }, [onlyUrgent, domain, permitSub]);

    return (
        <section
            aria-label="Kalender operasional"
            className="mt-4 bg-white rounded-lg border border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,30,54,0.05)]"
        >
            <CalendarToolbar
                view={view}
                onViewChange={handleViewChange}
                year={year}
                monthIdx={monthIdx}
                monthLabel={monthLabel}
                weekRangeLabel={weekRangeLabel}
                currentMonthKey={currentMonthKey}
                onPrev={() => (view === "week" ? stepDay(-7) : goMonth(-1))}
                onNext={() => (view === "week" ? stepDay(7) : goMonth(1))}
                onPickMonth={pickMonth}
                onToday={goToday}
                navLoading={navLoading}
                totalVisibleCount={events.length}
                domain={domain}
                onDomainChange={handleDomainChange}
                permitSub={permitSub}
                onPermitSubChange={handlePermitSubChange}
                domainCounts={domainCounts}
                permitSubCounts={permitSubCounts}
                onlyUrgent={onlyUrgent}
                urgentCount={urgentCount}
                onToggleUrgent={() => setOnlyUrgent((o) => !o)}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                canViewLoo={canViewLoo}
                showLoo={showLoo}
                looCount={looCount}
                onToggleLoo={handleToggleLoo}
                showCancelled={showCancelled}
                cancelledCount={cancelledCount}
                onToggleCancelled={() => setShowCancelled((c) => !c)}
                legendOpen={legendOpen}
                onToggleLegend={() => setLegendOpen((o) => !o)}
                activeLegendGroups={activeLegendGroups}
                onSelectLegendGroup={handleSelectLegendGroup}
            />

            {view === "month" && (
                <div className="grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:divide-x xl:divide-[#E2E5EA]">
                    <div className="px-3 sm:px-4 py-3">
                        <MonthGrid
                            monthIdx={monthIdx}
                            weeks={weeks}
                            cells={cells}
                            weekSegments={weekSegments}
                            byDay={byDay}
                            holidaysByDay={holidaysByDay}
                            selected={selected}
                            todayKey={todayKey}
                            rovingIdx={rovingIdx}
                            cellAriaLabels={cellAriaLabels}
                            selectedEventIds={selectedEventIds}
                            navLoading={navLoading}
                            onCellClick={handleCellClick}
                            onGoMonth={(delta) => goMonth(delta)}
                        />
                    </div>

                    <div className="hidden sm:block border-t border-[#E2E5EA] xl:border-t-0">
                        <DayInspector
                            dateKey={selected}
                            events={selectedEvents}
                            holidays={selectedHolidays}
                            embedded
                            onStepDay={stepDay}
                            canCreatePermit={canCreatePermit}
                            canManageSidak={canManageSidak}
                        />
                    </div>
                </div>
            )}

            {view === "week" && (
                <WeekGrid
                    weekDates={weekDates}
                    byDay={byDay}
                    holidaysByDay={holidaysByDay}
                    selected={selected}
                    todayKey={todayKey}
                    navLoading={navLoading}
                    onSelectDay={(k) => setSelected(k)}
                />
            )}

            {view === "agenda" && (
                <AgendaLedger
                    events={events}
                    holidaysByDay={holidaysByDay}
                    viewedMonthKey={viewedMonthKey}
                    todayKey={todayKey}
                    currentMonthKey={currentMonthKey}
                    navLoading={navLoading}
                    onGoToday={goToday}
                    onResetFilters={resetFilters}
                    hasActiveFilters={hasActiveFilters}
                />
            )}

            {view === "board" && (
                <BoardView
                    events={events}
                    filterLabel={boardFilterLabel}
                    viewedMonthKey={viewedMonthKey}
                    currentMonthKey={currentMonthKey}
                    navLoading={navLoading}
                    onGoToday={goToday}
                    onResetFilters={resetFilters}
                    hasActiveFilters={hasActiveFilters}
                />
            )}

            <DaySheet
                open={sheetOpen}
                onClose={() => setSheetOpen(false)}
                dateKey={selected}
                events={selectedEvents}
                holidays={selectedHolidays}
                onStepDay={stepDay}
                canCreatePermit={canCreatePermit}
                canManageSidak={canManageSidak}
            />
        </section>
    );
}

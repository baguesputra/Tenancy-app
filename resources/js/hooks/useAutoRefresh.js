import { useCallback, useEffect, useRef, useState } from 'react';

export function useAutoRefresh(enabled = true, interval = 30000) {
    const [lastUpdated, setLastUpdated] = useState(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const isRefreshingRef = useRef(false);
    const lastUpdatedRef = useRef(null);
    const refreshCallbackRef = useRef(null);

    const setRefreshCallback = useCallback((callback) => {
        refreshCallbackRef.current = callback;
    }, []);

    const refresh = useCallback(async () => {
        if (isRefreshingRef.current || !refreshCallbackRef.current) return;
        isRefreshingRef.current = true;
        setIsRefreshing(true);
        try {
            await refreshCallbackRef.current();
            const now = new Date();
            lastUpdatedRef.current = now;
            setLastUpdated(now);
        } finally {
            isRefreshingRef.current = false;
            setIsRefreshing(false);
        }
    }, []);

    useEffect(() => {
        if (!enabled) return undefined;

        const id = setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            refresh();
        }, interval);

        const onVisibilityChange = () => {
            if (typeof document === 'undefined' || document.hidden) return;
            const last = lastUpdatedRef.current;
            if (!last || Date.now() - last.getTime() >= interval) {
                refresh();
            }
        };

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisibilityChange);
        }

        return () => {
            clearInterval(id);
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', onVisibilityChange);
            }
        };
    }, [enabled, interval, refresh]);

    const formatRelativeTime = (date) => {
        if (!date) return 'Baru saja';
        const diff = (Date.now() - date.getTime()) / 1000;
        if (diff < 60) return 'Baru saja';
        if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
        return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    };

    return {
        refresh,
        lastUpdated,
        isRefreshing,
        setRefreshCallback,
        formattedLastUpdated: formatRelativeTime(lastUpdated),
    };
}

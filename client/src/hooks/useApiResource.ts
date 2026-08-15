import { useCallback, useEffect, useState, type DependencyList } from 'react';

export interface UseApiResourceResult<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
}

/**
 * Hook minimal para fetch (sin React Query, para mantener bundle pequeño).
 *
 * El segundo argumento `deps` se usa para memoizar el `fetcher`: cuando cambia
 * alguno de los deps, el effect re-corre y vuelve a fetchar. Pasar `[]` es válido
 * cuando el fetcher es completamente estable (no captura props/state).
 */
export function useApiResource<T>(
  fetcher: () => Promise<T>,
  deps: DependencyList = [],
): UseApiResourceResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // El fetcher se memoiza con `deps` a propósito: cuando cambian los deps, queremos
  // que el effect re-corra. ESLint no puede inferir esto (porque deps es opaco).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableFetcher = useCallback(fetcher, deps);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await stableFetcher();
      setData(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [stableFetcher]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload };
}

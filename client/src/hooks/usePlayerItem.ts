import { useQuery } from "@tanstack/react-query";
import type { Artifact } from "@shared/artifact";
import { apiRequest, queryClient } from "@/lib/queryClient";

// Only poll the revision stamp, not the embedded photos. No owner header
// even when the player tab and the GM editor run in the same browser.
export function usePlayerItem(id: string, interval = 8000) {
  const key = ["public-handout", id];
  return useQuery<Artifact>({
    queryKey: key,
    enabled: !!id,
    refetchInterval: (q) =>
      q.state.error ? (q.state.data ? interval : false) : interval,
    networkMode: "always",
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const url = "/api/screamsheets/" + encodeURIComponent(id);
      const current = queryClient.getQueryData<Artifact>(key);
      if (current) {
        const check = await (await apiRequest("GET", url + "?watch=1")).json();
        if (Number(check.stamp) === (current.updatedAt ?? current.createdAt))
          return current;
      }
      return (await apiRequest("GET", url)).json();
    },
  });
}

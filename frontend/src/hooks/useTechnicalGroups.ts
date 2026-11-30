import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { technicalGroupApi } from "@/api/features/technical-group.api";
import { topicKeys } from "@/hooks/useTopics";
import type {
  TechnicalGroupItem,
  TechnicalGroupPageParams,
} from "@/types/features/technical-group";

export const technicalGroupKeys = {
  all: ["technical-groups"] as const,
  lists: () => [...technicalGroupKeys.all, "list"] as const,
  list: (params: TechnicalGroupPageParams) => [...technicalGroupKeys.lists(), params] as const,
  active: () => [...technicalGroupKeys.all, "active"] as const,
};

export function useTechnicalGroupList(params: TechnicalGroupPageParams) {
  return useQuery({
    queryKey: technicalGroupKeys.list(params),
    queryFn: () => technicalGroupApi.getPage(params),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useActiveTechnicalGroups(enabled = true) {
  return useQuery({
    queryKey: technicalGroupKeys.active(),
    queryFn: technicalGroupApi.getActive,
    enabled,
    staleTime: 60_000,
  });
}

export function useTechnicalGroupMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: technicalGroupKeys.all }),
      queryClient.invalidateQueries({ queryKey: topicKeys.all }),
    ]);
  };

  const createTechnicalGroup = useMutation({
    mutationFn: (payload: Partial<TechnicalGroupItem>) => technicalGroupApi.create(payload),
    onSuccess: invalidateAll,
  });

  const updateTechnicalGroup = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number | string;
      data: Partial<TechnicalGroupItem>;
    }) => technicalGroupApi.update(id, data),
    onSuccess: invalidateAll,
  });

  const toggleTechnicalGroupStatus = useMutation({
    mutationFn: ({ id, active }: { id: number | string; active: boolean }) =>
      technicalGroupApi.changeStatus(id, active),
    onSuccess: invalidateAll,
  });

  const deleteTechnicalGroup = useMutation({
    mutationFn: async (id: number | string) => {
      const referenced = await technicalGroupApi.isReferenced(id);
      if (referenced) {
        throw new Error("TECHNICAL_GROUP_REFERENCED");
      }
      await technicalGroupApi.delete(id);
    },
    onSuccess: invalidateAll,
  });

  return {
    invalidateAll,
    createTechnicalGroup,
    updateTechnicalGroup,
    toggleTechnicalGroupStatus,
    deleteTechnicalGroup,
  };
}

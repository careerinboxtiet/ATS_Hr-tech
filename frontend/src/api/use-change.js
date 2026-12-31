import { useMutation, useQueryClient } from '@tanstack/react-query';

/** A mutation, and the kinds of data that may be different after it. Not awaited: a row that leaves its list takes its button with it. */
export function useChange(send, kinds) {
  const cache = useQueryClient();
  return useMutation({ mutationFn: send, onSettled: () => { for (const kind of kinds) cache.invalidateQueries({ queryKey: [kind] }); } });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api'
import type { MixPlaylist } from '../types'

export function usePlaylists() {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['playlists'], queryFn: api.playlists })

  function refresh() {
    return queryClient.invalidateQueries({ queryKey: ['playlists'] })
  }

  function storePlaylist(playlist: MixPlaylist) {
    queryClient.setQueryData<{ playlists: MixPlaylist[] }>(['playlists'], (current) => {
      if (!current) return { playlists: [playlist] }
      const exists = current.playlists.some((item) => item.id === playlist.id)
      return {
        playlists: exists
          ? current.playlists.map((item) => (item.id === playlist.id ? playlist : item))
          : [...current.playlists, playlist],
      }
    })
  }

  const create = useMutation({
    mutationFn: api.createPlaylist,
    onSuccess: () => { void refresh() },
  })
  const add = useMutation({
    mutationFn: ({ id, songIds }: { id: number; songIds: number[] }) => api.addToPlaylist(id, songIds),
    onSuccess: (result) => {
      storePlaylist(result.playlist)
      void refresh()
    },
  })
  const remove = useMutation({
    mutationFn: ({ id, songId }: { id: number; songId: number }) => api.removeFromPlaylist(id, songId),
    onSuccess: (result) => {
      storePlaylist(result.playlist)
      void refresh()
    },
  })
  const random = useMutation({
    mutationFn: api.randomPlaylist,
    onSuccess: () => { void refresh() },
  })
  const removeList = useMutation({
    mutationFn: api.deletePlaylist,
    onSuccess: () => { void refresh() },
  })
  const rename = useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => api.renamePlaylist(id, name),
    onSuccess: () => { void refresh() },
  })
  const reorder = useMutation({
    mutationFn: ({ id, songIds }: { id: number; songIds: number[] }) => api.reorderPlaylist(id, songIds),
    onSuccess: () => { void refresh() },
  })
  const clear = useMutation({
    mutationFn: api.clearPlaylist,
    onSuccess: () => { void refresh() },
  })

  return { query, create, add, remove, random, removeList, rename, reorder, clear }
}

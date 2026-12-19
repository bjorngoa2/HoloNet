export const services = ['video', 'photos', 'games'] as const
export type Service = typeof services[number]
export const activityHosts: Record<Service, string> = {
  video: 'videos.goa.no',
  photos: 'photos.goa.no',
  games: 'games.goa.no',
}

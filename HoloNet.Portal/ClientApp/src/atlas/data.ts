export type Layer = 'clients' | 'network' | 'services' | 'storage'

export type AtlasNode = {
  id: string
  name: string
  label: string
  description: string
  detail: string
  layer: Layer
  keywords?: string[]
  group?: 'services'
}

// Curated from docker-compose.yml and nginx/nginx.conf; this is not live state.
export const nodes: AtlasNode[] = [
  { id: 'clients', name: 'Clients', label: 'ACCESS', description: 'Browser & TV launcher', detail: 'Clients access HoloNet services over the local network.', layer: 'clients' },
  { id: 'dns', name: 'Local DNS', label: 'DISCOVERY', description: 'dnsmasq', detail: 'Local DNS resolves HoloNet hostnames on the home network.', layer: 'network' },
  { id: 'nginx', name: 'Nginx', label: 'GATEWAY', description: 'Reverse proxy', detail: 'The reverse proxy routes service hostnames to their corresponding containers.', layer: 'network' },
  { id: 'video', name: 'Video', label: 'SERVICE  /  01', description: 'Library & streaming', detail: 'Video serves the local video library and streaming features.', layer: 'services', keywords: ['videos.goa.no'], group: 'services' },
  { id: 'photos', name: 'Photos', label: 'SERVICE  /  02', description: 'Photo library', detail: 'Photos serves images from the configured photo library.', layer: 'services', keywords: ['photos.goa.no'], group: 'services' },
  { id: 'games', name: 'Games', label: 'SERVICE  /  03', description: 'Game catalog', detail: 'Games reads metadata for the retro game library.', layer: 'services', keywords: ['games.goa.no'], group: 'services' },
  { id: 'storage', name: 'Media storage', label: 'PERSISTENCE', description: 'Local volumes', detail: 'The services read their own media volumes; Video also has a persistent state volume.', layer: 'storage' },
]

export const connections = [
  { from: 'clients', to: 'nginx', label: 'HTTP requests' },
  { from: 'clients', to: 'dns', label: 'Name resolution' },
  { from: 'nginx', to: 'video', label: 'videos.goa.no' },
  { from: 'nginx', to: 'photos', label: 'photos.goa.no' },
  { from: 'nginx', to: 'games', label: 'games.goa.no' },
  { from: 'video', to: 'storage', label: 'Video and state volumes' },
  { from: 'photos', to: 'storage', label: 'Photo volume' },
  { from: 'games', to: 'storage', label: 'Game volume' },
]

import {CodeXml,Cpu,MessageSquare} from 'lucide-react'
import type {Item} from './model'

/**
 * A project's cover image. Projects without an uploaded photo get a restrained monochrome tile
 * with the community's icon, so the feed keeps its rhythm without inventing imagery.
 */
export function Thumbnail({x}:{x:Pick<Item,'title'|'photos'|'community'|'topic'>}){
  if(x.photos[0])return <img src={x.photos[0]} alt={x.title} loading="lazy" decoding="async"/>
  const Icon=x.topic?MessageSquare:x.community==='software'?CodeXml:Cpu
  return <span className="fallback" role="img" aria-label={x.title}><Icon aria-hidden="true"/></span>}

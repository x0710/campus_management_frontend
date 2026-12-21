export interface ThemeMeta {
  id: 'silver' | 'return' | 'relic' | 'orbis' | 'frog'
  name: string
  description: string
  /** 这套主题下有几种子样式（月读 4 种：月读空间 / 夜祭 / 恶魔 / 168） */
  styles: number
  color: string
  dark: boolean
}

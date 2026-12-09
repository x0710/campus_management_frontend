import { writeFileSync } from 'node:fs'
import { portalHtml, projectBases } from './portal.ts'

writeFileSync('dist/index.html', portalHtml(projectBases()))

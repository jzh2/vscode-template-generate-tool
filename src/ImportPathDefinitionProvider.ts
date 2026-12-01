import {
  DefinitionProvider,
  TextDocument,
  Position,
  Definition,
  Location,
  Uri
} from 'vscode'
import { dirname, join } from 'path'
import { existsSync, statSync } from 'fs'
import { getProject } from './utils'

// 内置语言服务能解析的扩展名，按 webpack 常见解析顺序探测
const builtinExtensions = [
  '.ts',
  '.tsx',
  '.d.ts',
  '.js',
  '.jsx',
  '.mjs',
  '.json'
]

// 匹配 from '...' / import('...') / import '...' 中的模块路径
const importPattern = /(?:from\s*|import\s*\(|import\s+)(['"])([^'"]+)\1/g

// 省略 .vue 后缀的 import 路径跳转
export class ImportPathDefinitionProvider implements DefinitionProvider {
  public async provideDefinition(
    document: TextDocument,
    position: Position
  ): Promise<Definition | undefined> {
    const lineText = document.lineAt(position.line).text
    // 注释行：把行首 // 替换为等长空格，保持光标列不变
    const parsedText = lineText.replace(/^(\s*)\/\//, (_, indent: string) => {
      return indent + '  '
    })

    importPattern.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = importPattern.exec(parsedText))) {
      const modulePath = match[2]
      const pathStart = match.index + match[0].length - modulePath.length - 1
      const pathEnd = pathStart + modulePath.length
      if (position.character < pathStart || position.character > pathEnd) {
        continue
      }
      return this.resolveImportPath(document, modulePath)
    }
    return
  }

  private resolveImportPath(
    document: TextDocument,
    modulePath: string
  ): Definition | undefined {
    // 已带后缀的路径交给内置语言服务
    if (/\.[a-zA-Z0-9]+$/.test(modulePath)) {
      return
    }

    let basePath: string
    if (modulePath.startsWith('@/')) {
      basePath = join(
        getProject(document.uri).projectPath,
        'src',
        modulePath.slice(2)
      )
    } else if (modulePath.startsWith('./') || modulePath.startsWith('../')) {
      basePath = join(dirname(document.uri.fsPath), modulePath)
    } else {
      return
    }

    // 内置 provider 能解析时直接返回，避免与它产生两个跳转目标
    for (const extension of builtinExtensions) {
      if (
        this.isFile(`${basePath}${extension}`) ||
        this.isFile(join(basePath, `index${extension}`))
      ) {
        return
      }
    }

    const vueFile = `${basePath}.vue`
    if (this.isFile(vueFile)) {
      return new Location(Uri.file(vueFile), new Position(0, 0))
    }
    const indexVueFile = join(basePath, 'index.vue')
    if (this.isFile(indexVueFile)) {
      return new Location(Uri.file(indexVueFile), new Position(0, 0))
    }
    return
  }

  private isFile(filePath: string) {
    return existsSync(filePath) && statSync(filePath).isFile()
  }
}

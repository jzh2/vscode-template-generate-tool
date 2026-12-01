import { commands, Uri, workspace, window } from 'vscode'
import { execSync } from 'child_process'
import { existsSync, readdirSync, statSync } from 'fs'
import { join, relative } from 'path'

// 打开最近文件
export function getRecentFileDisposable() {
  return commands.registerCommand(
    `vscode-template-generate-tool.openRecentFile`,
    async (uri: Uri) => {
      // git 输出的文件路径相对仓库根目录，不能直接拼接右键目录
      let gitRoot = uri.fsPath
      try {
        gitRoot = execSync(`git rev-parse --show-toplevel`, {
          cwd: uri.fsPath
        })
          .toString()
          .trim()
      } catch (error) {}
      // git log 输出相对仓库根，只保留右键目录及其子目录下的文件
      const folderPrefix = relative(gitRoot, uri.fsPath).replace(/\\/g, '/')
      const filePrefix = folderPrefix ? `${folderPrefix}/` : ''
      let gitFiles: string[] = []
      try {
        gitFiles = execSync(`git status -s`, { cwd: uri.fsPath })
          .toString()
          .split('\n')
          .slice(0, -1)
          .filter(item => !/^(D.|.D) /.test(item))
          .map(item =>
            item
              .slice(3)
              .replace(/.+ -> /, '')
              .replace(/"/g, '')
          )
          .filter(item => !item.startsWith('../') && !item.endsWith('/'))
      } catch (error) {}
      // 按顺序优先打开views、pages、src文件夹内文件，basePath 为文件列表的基准目录
      function openGitFile(files: string[], basePath: string) {
        let gitFile = files[0]
        const keywords = ['views/', 'pages/', 'src/']
        for (const keyword of keywords) {
          const file = files.find(file => file.includes(keyword))
          if (file) {
            gitFile = file
            break
          }
        }
        workspace
          .openTextDocument(join(basePath, gitFile))
          .then(async doc => {
            window.showTextDocument(doc)
          })
      }
      if (gitFiles.length > 0) {
        openGitFile(gitFiles, uri.fsPath)
      } else {
        // 没有未提交文件时，依次查找前一次、前两次……前五次提交记录里的文件
        for (let commitCount = 1; commitCount <= 5; commitCount++) {
          let commitFiles: string[] = []
          try {
            commitFiles = execSync(
              `git log -${commitCount} --name-only --pretty=format:`,
              { cwd: uri.fsPath }
            )
              .toString()
              .split('\n')
              .map(item => item.trim())
              .filter(Boolean)
              .filter(
                (item, index, list) =>
                  list.indexOf(item) === index &&
                  (!filePrefix || item.startsWith(filePrefix)) &&
                  !item.endsWith('/') &&
                  existsSync(join(gitRoot, item))
              )
          } catch (error) {}
          if (commitFiles.length > 0) {
            openGitFile(commitFiles, gitRoot)
            return
          }
        }
        // 找出文件夹内第一个文件
        function findFirstFileInFolder(folderPath: string): string | null {
          try {
            const files = readdirSync(folderPath)
            for (const file of files) {
              const filePath = join(folderPath, file)
              const stat = statSync(filePath)
              if (stat.isFile()) {
                return filePath
              } else if (stat.isDirectory()) {
                const firstFileInSubFolder = findFirstFileInFolder(filePath)
                if (firstFileInSubFolder) {
                  return firstFileInSubFolder
                }
              }
            }
            return null
          } catch (error) {
            return null
          }
        }
        const dirFile = findFirstFileInFolder(uri.fsPath)
        if (dirFile) {
          // 先找src
          const srcFile = findFirstFileInFolder(join(uri.fsPath, 'src'))
          if (srcFile) {
            // src里找views
            const viewsFile = findFirstFileInFolder(
              join(uri.fsPath, 'src', 'views')
            )
            if (viewsFile) {
              workspace.openTextDocument(viewsFile).then(async doc => {
                window.showTextDocument(doc)
              })
            } else {
              workspace.openTextDocument(srcFile).then(async doc => {
                window.showTextDocument(doc)
              })
            }
          } else {
            // 再找pages
            const pagesFile = findFirstFileInFolder(join(uri.fsPath, 'pages'))
            if (pagesFile) {
              workspace.openTextDocument(pagesFile).then(async doc => {
                window.showTextDocument(doc)
              })
            } else {
              workspace.openTextDocument(dirFile).then(async doc => {
                window.showTextDocument(doc)
              })
            }
          }
        } else {
          window.showInformationMessage('文件夹是空的')
        }
      }
    }
  )
}

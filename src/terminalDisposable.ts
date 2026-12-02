import { commands, workspace, MessageItem, window, Uri } from 'vscode'
import { dirname } from 'path'
import { existsSync, statSync } from 'fs'

// 终端命令
export function getTerminalDisposable(
  commandName: string,
  commandContent: string,
  commandIndex?: number
) {
  return commands.registerCommand(
    `vscode-template-generate-tool.${commandName}`,
    async (resource?: Uri | { rootUri?: Uri }) => {
      let content = commandContent
      if (!content) {
        const configuration = workspace.getConfiguration()
        content =
          configuration.get(
            `vscode-template-generate-tool.customTerminal${commandIndex}`
          ) || ''
      }
      if (content) {
        // 优先使用右键选中的目录；SCM 菜单传入的是 SourceControl，取 rootUri
        const uri = resource instanceof Uri ? resource : resource?.rootUri
        let cwd: string | undefined
        if (uri && uri.fsPath && existsSync(uri.fsPath)) {
          cwd = statSync(uri.fsPath).isDirectory()
            ? uri.fsPath
            : dirname(uri.fsPath)
        }
        const terminal = cwd ? window.createTerminal({ cwd }) : window.createTerminal()
        terminal.show()
        terminal.sendText(content)
      } else {
        const yes: MessageItem = { title: '是' }
        const no: MessageItem = { title: '否', isCloseAffordance: true }
        const result = await window.showInformationMessage(
          `自定义命令未设置，是否去设置`,
          yes,
          no
        )
        if (result === yes) {
          commands.executeCommand(
            'workbench.action.openSettings',
            '@ext:jzh.vscode-template-generate-tool'
          )
        }
      }
    }
  )
}

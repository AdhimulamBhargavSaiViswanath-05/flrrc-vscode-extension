import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { ChatMessageHandler } from "./chatMessageHandler";
import { createGradioService } from "./gradioService";
import { getWebviewHtml } from "./webview";

type GradioService = ReturnType<typeof createGradioService>;
let gradioService: GradioService | undefined;

class FlrrcSidebarProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private webviewReady = false;
  private introductionRequested = false;

  constructor(
    private readonly service: GradioService,
    private readonly output: vscode.OutputChannel,
    private readonly subscriptions: vscode.Disposable[],
    private readonly version: string
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: []
    };

    const handler = new ChatMessageHandler(
      question => this.service.ask(question),
      message => webviewView.webview.postMessage(message),
      diagnostic => this.output.appendLine(diagnostic)
    );
    const messageSubscription = webviewView.webview.onDidReceiveMessage(message => {
      if (this.isReadyMessage(message)) {
        this.webviewReady = true;
        this.sendIntroductionIfRequested();
        return;
      }
      handler.handleMessage(message);
    });

    this.subscriptions.push(messageSubscription);
    this.subscriptions.push(
      webviewView.onDidChangeVisibility(() => {
        if (!webviewView.visible) {
          this.webviewReady = false;
        }
      })
    );
    this.subscriptions.push(
      webviewView.onDidDispose(() => {
        messageSubscription.dispose();
        this.view = undefined;
        this.webviewReady = false;
      })
    );
    webviewView.webview.html = getWebviewHtml(
      randomBytes(16).toString("base64"),
      this.version
    );
  }

  showIntroduction(): void {
    this.introductionRequested = true;
    this.view?.show();
    this.sendIntroductionIfRequested();
  }

  private isReadyMessage(message: unknown): boolean {
    return (
      typeof message === "object" &&
      message !== null &&
      !Array.isArray(message) &&
      Object.keys(message).length === 1 &&
      "type" in message &&
      message.type === "ready"
    );
  }

  private sendIntroductionIfRequested(): void {
    if (!this.introductionRequested || !this.webviewReady || !this.view) {
      return;
    }

    this.introductionRequested = false;
    void this.view.webview
      .postMessage({ type: "showIntroduction" })
      .then(
        sent => {
          if (!sent) {
            this.webviewReady = false;
            this.introductionRequested = true;
          }
        },
        error => {
          this.webviewReady = false;
          this.introductionRequested = true;
          this.output.appendLine(
            `Could not reopen the FLRRC Engine introduction: ${
              error instanceof Error ? error.message : String(error)
            }`
          );
        }
      );
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("FLRRC Engine");
  gradioService = createGradioService();
  const provider = new FlrrcSidebarProvider(
    gradioService,
    output,
    context.subscriptions,
    String(context.extension.packageJSON.version)
  );
  context.subscriptions.push(
    output,
    vscode.window.registerWebviewViewProvider("flrrcEngine.sidebar", provider),
    vscode.commands.registerCommand("flrrcEngine.showIntroduction", async () => {
      await vscode.commands.executeCommand(
        "workbench.action.focusView",
        "flrrcEngine.sidebar"
      );
      provider.showIntroduction();
    })
  );
}

export async function deactivate(): Promise<void> {
  const service = gradioService;
  gradioService = undefined;
  await service?.dispose();
}

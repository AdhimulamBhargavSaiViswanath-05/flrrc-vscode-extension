import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { ChatMessageHandler } from "./chatMessageHandler";
import { createGradioService } from "./gradioService";
import { getWebviewHtml } from "./webview";

type GradioService = ReturnType<typeof createGradioService>;
let gradioService: GradioService | undefined;

class FlrrcSidebarProvider implements vscode.WebviewViewProvider {
  constructor(
    private readonly service: GradioService,
    private readonly output: vscode.OutputChannel,
    private readonly subscriptions: vscode.Disposable[]
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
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
      handler.handleMessage(message);
    });

    this.subscriptions.push(messageSubscription);
    this.subscriptions.push(
      webviewView.onDidDispose(() => messageSubscription.dispose())
    );
    webviewView.webview.html = getWebviewHtml(randomBytes(16).toString("base64"));
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("FLRRC Engine");
  gradioService = createGradioService();
  const provider = new FlrrcSidebarProvider(
    gradioService,
    output,
    context.subscriptions
  );
  context.subscriptions.push(
    output,
    vscode.window.registerWebviewViewProvider("flrrcEngine.sidebar", provider)
  );
}

export async function deactivate(): Promise<void> {
  const service = gradioService;
  gradioService = undefined;
  await service?.dispose();
}

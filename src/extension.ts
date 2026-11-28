import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { getWebviewHtml } from "./webview";

class FlrrcSidebarProvider implements vscode.WebviewViewProvider {
  resolveWebviewView(webviewView: vscode.WebviewView): void {
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: []
    };

    webviewView.webview.html = getWebviewHtml(randomBytes(16).toString("base64"));
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const provider = new FlrrcSidebarProvider();
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider("flrrcEngine.sidebar", provider)
  );
}

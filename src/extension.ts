import * as vscode from 'vscode';
import { generateConstructorWithDINew } from './di';

export function activate(context: vscode.ExtensionContext) {
	const disposable = vscode.commands.registerCommand('vscode-pikabu-php-helper.generateConstructor', () => {
		generateConstructorWithDINew();
	});

	context.subscriptions.push(disposable);
}

export function deactivate() {}

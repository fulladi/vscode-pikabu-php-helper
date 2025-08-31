import * as vscode from 'vscode';
import { generateConstructorWithDI } from './di';

export function activate(context: vscode.ExtensionContext) {
	const disposable = vscode.commands.registerCommand('vscode-pikabu-php-helper.generateConstructor', () => {
		generateConstructorWithDI();
	});

	context.subscriptions.push(disposable);
}

export function deactivate() {}

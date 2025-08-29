import * as vscode from 'vscode';
import { generateConstructorWithDI } from './di';

export function activate(context: vscode.ExtensionContext) {
	console.log('Congratulations, your extension "vscode-pikabu-php-di" is now active!');

	const disposable = vscode.commands.registerCommand('vscode-pikabu-php-di.generateConstructor', () => {
		generateConstructorWithDI();
	});

	context.subscriptions.push(disposable);
}

export function deactivate() {}

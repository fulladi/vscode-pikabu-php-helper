import * as vscode from 'vscode';
import { generateConstructorWithDINew } from './di';
import { createMigration } from './migration';

export function activate(context: vscode.ExtensionContext) {
	const disposableConstructor = vscode.commands.registerCommand('vscode-pikabu-php-helper.generateConstructor', () => {
		generateConstructorWithDINew();
	});

	const disposableMigration = vscode.commands.registerCommand('vscode-pikabu-php-helper.createMigration', () => {
		createMigration();
	});

	context.subscriptions.push(disposableConstructor);
	context.subscriptions.push(disposableMigration);
}

export function deactivate() {}

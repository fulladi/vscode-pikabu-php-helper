import * as vscode from 'vscode';
import { generateConstructorWithDINew } from './di';
import { createMigration, applyMigrations, rollbackMigration } from './migration';

export function activate(context: vscode.ExtensionContext) {
	const disposableConstructor = vscode.commands.registerCommand('vscode-pikabu-php-helper.generateConstructor', () => {
		generateConstructorWithDINew();
	});

	const disposableMigrationCreate = vscode.commands.registerCommand('vscode-pikabu-php-helper.createMigration', () => {
		createMigration();
	});

	const disposableMigrationApply = vscode.commands.registerCommand('vscode-pikabu-php-helper.applyMigrations', () => {
		applyMigrations();
	});

	const disposableMigrationRollback = vscode.commands.registerCommand('vscode-pikabu-php-helper.rollbackMigration', () => {
		rollbackMigration();
	});

	context.subscriptions.push(disposableConstructor);
	context.subscriptions.push(disposableMigrationCreate);
	context.subscriptions.push(disposableMigrationApply);
	context.subscriptions.push(disposableMigrationRollback);
}

export function deactivate() {}

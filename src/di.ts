import * as vscode from 'vscode';

interface Property {
	visibility: string;
	type: string;
	name: string;
	variableName: string;
}

function parseProperties(selectedText: string): Property[] {
	const properties: Property[] = [];
	
	// Clean up the selected text - remove comments and normalize whitespace
	const cleanText = selectedText
		.replace(/\/\*[\s\S]*?\*\//g, '') // Remove block comments
		.replace(/\/\/.*$/gm, '') // Remove line comments
		.replace(/\s+/g, ' ') // Normalize whitespace
		.trim();
	
	// Regex pattern to match PHP class properties like: private SomeService $someService;
	// Captures: visibility (private|public|protected), type (class name), variable name
	// Updated pattern to handle namespaced types and optional readonly modifier
	const propertyPattern = /(private|public|protected)(?:\s+readonly)?\s+([A-Za-z_\\][A-Za-z0-9_\\]*)\s+\$([a-zA-Z_][a-zA-Z0-9_]*)\s*;/g;
	
	let match;
	while ((match = propertyPattern.exec(cleanText)) !== null) {
		const [, visibility, type, variableName] = match;
		
		// Extract just the class name from namespaced type
		const className = type.split('\\').pop() || type;
		
		properties.push({
			visibility,
			type: className,
			name: variableName,
			variableName: '$' + variableName
		});
	}
	
	return properties;
}

function generateConstructor(properties: Property[]): string {
	if (properties.length === 0) {
		return '';
	}
	
	// Generate constructor body with DI initialization (using tabs for indentation)
	const initializations = properties.map(prop => 
		`\t\t$this->${prop.name} = di()->get(${prop.type}::class);`
	).join('\n');
	
	return `\tpublic function __construct() {
${initializations}
\t}\n`;
}

function findConstructorInsertPosition(editor: vscode.TextEditor, selection: vscode.Selection): vscode.Position {
	const documentText = editor.document.getText();
	
	// Check if constructor already exists
	const constructorMatch = documentText.match(/public\s+function\s+__construct/);
	if (constructorMatch) {
		// If constructor exists, we'll replace it or insert after properties
		// For now, let's insert after the selected properties
		return new vscode.Position(selection.end.line + 1, 0);
	}
	
	// Find the best position: after all properties but before methods
	const lines = documentText.split('\n');
	let insertLine = selection.end.line + 1;
	
	// Look for the first method after the selection to insert before it
	for (let i = selection.end.line + 1; i < lines.length; i++) {
		const line = lines[i].trim();
		
		// Skip empty lines and comments
		if (line === '' || line.startsWith('//') || line.startsWith('/*') || line.startsWith('*')) {
			continue;
		}
		
		// If we find a method, insert before it
		if (line.match(/^(public|private|protected)\s+function/) && !line.includes('__construct')) {
			insertLine = i;
			break;
		}
		
		// If we find the end of the class, insert before it
		if (line.includes('}') && i > selection.end.line + 5) {
			insertLine = i;
			break;
		}
	}
	
	return new vscode.Position(insertLine, 0);
}

export function generateConstructorWithDI(): void {
	const editor = vscode.window.activeTextEditor;
	
	if (!editor) {
		vscode.window.showErrorMessage('No active editor');
		return;
	}
	
	// Check if it's a PHP file
	if (editor.document.languageId !== 'php') {
		vscode.window.showErrorMessage('This command only works with PHP files');
		return;
	}
	
	const selection = editor.selection;
	
	if (selection.isEmpty) {
		vscode.window.showErrorMessage('Please select the class properties to generate constructor for');
		return;
	}
	
	const selectedText = editor.document.getText(selection);
	const properties = parseProperties(selectedText);
	
	if (properties.length === 0) {
		vscode.window.showErrorMessage('No valid PHP properties found in selection. Expected format: "private ClassName $propertyName;"');
		return;
	}
	
	const constructor = generateConstructor(properties);
	
	// Find the position to insert the constructor
	const documentText = editor.document.getText();
	const classMatch = documentText.match(/class\s+\w+[^{]*{/);
	
	if (!classMatch) {
		vscode.window.showErrorMessage('Could not find class definition');
		return;
	}
	
	// Check if constructor already exists and warn user
	const existingConstructor = documentText.match(/public\s+function\s+__construct/);
	if (existingConstructor) {
		const action = vscode.window.showWarningMessage(
			'Constructor already exists. Do you want to add DI initialization after existing constructor?',
			'Yes', 'Cancel'
		);
		
		action.then(choice => {
			if (choice === 'Yes') {
				const insertPosition = findConstructorInsertPosition(editor, selection);
				insertConstructor(editor, insertPosition, constructor, properties.length);
			}
		});
		return;
	}
	
	const insertPosition = findConstructorInsertPosition(editor, selection);
	insertConstructor(editor, insertPosition, constructor, properties.length);
}

function insertConstructor(editor: vscode.TextEditor, position: vscode.Position, constructor: string, propertyCount: number): void {
	editor.edit(editBuilder => {
		editBuilder.insert(position, '\n' + constructor + '\n');
	}).then(() => {
		vscode.window.showInformationMessage(`Generated constructor with ${propertyCount} properties initialized via DI`);
	});
}
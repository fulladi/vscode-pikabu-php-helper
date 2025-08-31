import * as vscode from 'vscode';
import * as PhpParser from "php-parser";
import * as PHP from './php';
import * as Formatter from './php_formatter';
import * as PropIr from './php_props_ir';

interface Property {
	visibility: string;
	type: string;
	name: string;
	variableName: string;
}

export function generateConstructorWithDINew(): void {
	const editor = vscode.window.activeTextEditor;
	
	if (!editor) {
		vscode.window.showErrorMessage('No active editor');
		return;
	}
	
	if (editor.document.languageId !== 'php') {
		vscode.window.showErrorMessage('This command only works with PHP files');
		return;
	}
	
	const selection = editor.selection;
	
	if (selection.isEmpty) {
		vscode.window.showErrorMessage('Please select the class properties to generate constructor for');
		return;
	}
	
	try {
		// Step 1: Получить выделенный текст и его абсолютные значения
		const document = editor.document;
		const selectionOffset = document.offsetAt(selection.start);
		const selectionLength = document.offsetAt(selection.end) - selectionOffset;
		
		// Step 2: Получить AST класса через PhpParser.Engine
		const documentText = document.getText();
		const parser = new (PhpParser as any).Engine({
			parser: { php8: true, extractDoc: true },
			ast: { withPositions: true, withSource: false },
		});
		
		const ast = parser.parseCode(documentText);
		const classes = PHP.findPhpClasses(ast);
		
		if (classes.length === 0) {
			vscode.window.showErrorMessage('No PHP class found in the current file');
			return;
		}
		
		// Найти класс, в котором происходит выделение
		const targetClass = findClassContainingSelection(classes, selectionOffset, selectionLength);
		if (!targetClass) {
			vscode.window.showErrorMessage('Could not find class containing the selection');
			return;
		}
		
		// Step 3: Найти свойства класса в области выделения
		const allProperties = PHP.findClassProperties(targetClass);
		const selectedProperties = filterPropertiesBySelection(allProperties, selectionOffset, selectionLength);
		
		if (selectedProperties.length === 0) {
			vscode.window.showErrorMessage('No valid properties found in selection');
			return;
		}
		
		// Step 4: Найти или создать конструктор
		let constructor = PHP.findConstructorInClass(targetClass);
		const isNewConstructor = constructor === null;
		
		if (isNewConstructor) {
			constructor = PHP.makeEmptyConstructorAst();
		}
		
		// Step 5: Преобразовать свойства в IR и добавить в конструктор
		for (const prop of selectedProperties) {
			const ir = PropIr.makePropertyIr(prop);
			PHP.addAssignmentToConstructor(constructor!, prop.name, ir);
		}
		
		// Step 6: Преобразовать конструктор в строку
		const constructorString = Formatter.constructorToString(constructor!);
		
		// Step 7: Заменить/вставить конструктор в класс
		if (isNewConstructor) {
			insertNewConstructor(editor, targetClass, constructorString, selectedProperties.length);
		} else {
			replaceExistingConstructor(editor, targetClass, constructorString, selectedProperties.length);
		}
		
	} catch (error) {
		vscode.window.showErrorMessage(`Error generating constructor: ${error}`);
	}
}

export function generateConstructorWithDI(): void {
	const editor = vscode.window.activeTextEditor;
	
	if (!editor) {
		vscode.window.showErrorMessage('No active editor');
		return;
	}
	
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
	const existingConstructor = documentText.match(/(public|protected|private)\s+function\s+__construct/);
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
	const propertyPattern = /(public|protected|private)(?:\s+readonly)?\s+([A-Za-z_\\][A-Za-z0-9_\\]*)\s+\$([a-zA-Z_][a-zA-Z0-9_]*)\s*;/g;
	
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

function insertConstructor(editor: vscode.TextEditor, position: vscode.Position, constructor: string, propertyCount: number): void {
	editor.edit(editBuilder => {
		editBuilder.insert(position, constructor + '\n');
	}).then(() => {
		vscode.window.showInformationMessage(`Generated constructor with ${propertyCount} properties initialized via DI`);
	});
}

function findClassContainingSelection(classes: PHP.FoundClass[], selectionOffset: number, selectionLength: number): PHP.FoundClass | null {
	for (const cls of classes) {
		const node = cls.node;
		if (node.loc && node.loc.start && node.loc.end) {
			// Преобразуем позиции в offset
			const classStart = node.loc.start.offset || 0;
			const classEnd = node.loc.end.offset || 0;
			
			// Проверяем, что выделение находится внутри класса
			if (selectionOffset >= classStart && (selectionOffset + selectionLength) <= classEnd) {
				return cls;
			}
		}
	}
	return null;
}

function filterPropertiesBySelection(properties: PHP.FoundProperty[], selectionOffset: number, selectionLength: number): PHP.FoundProperty[] {
	return properties.filter(prop => {
		const node = prop.propertyNode;
		if (node.loc && node.loc.start && node.loc.end) {
			const propStart = node.loc.start.offset || 0;
			const propEnd = node.loc.end.offset || 0;
			
			// Проверяем, что свойство пересекается с областью выделения
			return !(propEnd < selectionOffset || propStart > (selectionOffset + selectionLength));
		}
		return false;
	});
}

function insertNewConstructor(editor: vscode.TextEditor, targetClass: PHP.FoundClass, constructorString: string, propertyCount: number): void {
	// Найти позицию после последнего свойства класса
	const document = editor.document;
	const allProperties = PHP.findClassProperties(targetClass);
	
	let insertPosition: vscode.Position;
	
	if (allProperties.length > 0) {
		// Найти последнее свойство
		let lastProperty = allProperties[0];
		for (const prop of allProperties) {
			const propNode = prop.propertyNode;
			const lastPropNode = lastProperty.propertyNode;
			
			if (propNode.loc && lastPropNode.loc) {
				if ((propNode.loc.end.offset || 0) > (lastPropNode.loc.end.offset || 0)) {
					lastProperty = prop;
				}
			}
		}
		
		// Вставить после последнего свойства
		const lastPropEnd = lastProperty.propertyNode.loc?.end;
		if (lastPropEnd) {
			insertPosition = new vscode.Position(lastPropEnd.line - 1, lastPropEnd.column);
		} else {
			insertPosition = new vscode.Position(editor.selection.end.line + 1, 0);
		}
	} else {
		// Если свойств нет, вставить после объявления класса
		insertPosition = new vscode.Position(editor.selection.end.line + 1, 0);
	}
	
	editor.edit(editBuilder => {
		editBuilder.insert(insertPosition, '\n\t' + constructorString + '\n');
	}).then(() => {
		vscode.window.showInformationMessage(`Generated constructor with ${propertyCount} properties initialized via DI`);
	});
}

function replaceExistingConstructor(editor: vscode.TextEditor, targetClass: PHP.FoundClass, constructorString: string, propertyCount: number): void {
	const constructor = PHP.findConstructorInClass(targetClass);
	if (!constructor) {
		vscode.window.showErrorMessage('Constructor not found');
		return;
	}
	
	const node = constructor.methodNode;
	if (node.loc && node.loc.start && node.loc.end) {
		const startPos = new vscode.Position(node.loc.start.line - 1, node.loc.start.column);
		const endPos = new vscode.Position(node.loc.end.line - 1, node.loc.end.column);
		const range = new vscode.Range(startPos, endPos);
		
		editor.edit(editBuilder => {
			editBuilder.replace(range, '\t' + constructorString);
		}).then(() => {
			vscode.window.showInformationMessage(`Updated constructor with ${propertyCount} properties initialized via DI`);
		});
	} else {
		vscode.window.showErrorMessage('Could not determine constructor position');
	}
}
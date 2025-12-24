import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export async function createMigration(): Promise<void> {
    try {
        // Получаем название миграции от пользователя
        const migrationName = await vscode.window.showInputBox({
            prompt: 'Введите название миграции',
            placeHolder: 'create_users_table',
            validateInput: (value: string) => {
                if (!value || value.trim().length === 0) {
                    return 'Название миграции не может быть пустым';
                }
                // Проверяем что название содержит только разрешенные символы
                if (!/^[a-zA-Z0-9_]+$/.test(value.trim())) {
                    return 'Название может содержать только буквы, цифры и подчеркивания';
                }
                return null;
            }
        });

        // Если пользователь отменил ввод или не ввел название
        if (!migrationName) {
            return;
        }

        // Получаем корневую папку проекта
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
            vscode.window.showErrorMessage('Не найдена корневая папка проекта');
            return;
        }

        const workspaceRoot = workspaceFolders[0].uri.fsPath;
        
        // Проверяем существование файла ./run
        const runFilePath = path.join(workspaceRoot, 'run');
        try {
            await vscode.workspace.fs.stat(vscode.Uri.file(runFilePath));
        } catch (error) {
            vscode.window.showErrorMessage('Файл ./run не найден в корне проекта');
            return;
        }

        // Получаем список файлов до выполнения команды
        const migrationDirs = await findMigrationDirectories(workspaceRoot);
        const filesBefore = new Set<string>();
        
        for (const dir of migrationDirs) {
            try {
                const files = await fs.promises.readdir(dir);
                files.forEach(file => {
                    if (file.endsWith('.php')) {
                        filesBefore.add(path.join(dir, file));
                    }
                });
            } catch (error) {
                // Игнорируем ошибки, если директория не существует
            }
        }

        // Показываем индикатор прогресса
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Создание миграции: ${migrationName.trim()}`,
            cancellable: false
        }, async (progress) => {
            try {
                progress.report({ increment: 0, message: "Выполнение команды..." });
                
                // Выполняем команду программно
                const command = `./run migration-create ${migrationName.trim()}`;
                const { stdout, stderr } = await execAsync(command, { 
                    cwd: workspaceRoot,
                    timeout: 30000 // 30 секунд timeout
                });

                progress.report({ increment: 80, message: "Поиск созданного файла..." });

                // Выводим результат команды в консоль для отладки
                if (stdout) {
                    console.log('Migration command output:', stdout);
                }
                if (stderr) {
                    console.error('Migration command stderr:', stderr);
                }

                progress.report({ increment: 90, message: "Открытие файла..." });

                // Ищем и открываем созданный файл
                await openCreatedMigrationFile(workspaceRoot, migrationDirs, filesBefore, migrationName.trim());
                
                progress.report({ increment: 100, message: "Готово!" });
                
                vscode.window.showInformationMessage(`Миграция "${migrationName.trim()}" успешно создана!`);

            } catch (error) {
                console.error('Ошибка выполнения команды миграции:', error);
                
                // Определяем тип ошибки для более понятного сообщения
                let errorMessage = `Ошибка при создании миграции: ${error}`;
                
                if (error instanceof Error) {
                    if (error.message.includes('timeout')) {
                        errorMessage = 'Превышено время ожидания выполнения команды (30 сек)';
                    } else if (error.message.includes('ENOENT')) {
                        errorMessage = 'Файл ./run не найден или не является исполняемым';
                    } else if (error.message.includes('permission denied')) {
                        errorMessage = 'Недостаточно прав для выполнения команды ./run';
                    }
                }
                
                vscode.window.showErrorMessage(errorMessage);
                throw error;
            }
        });

    } catch (error) {
        console.error('Ошибка при создании миграции:', error);
        vscode.window.showErrorMessage(`Ошибка при создании миграции: ${error}`);
    }
}

export async function applyMigrations(): Promise<void> {
    try {
        // Получаем корневую папку проекта
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
            vscode.window.showErrorMessage('Не найдена корневая папка проекта');
            return;
        }

        const workspaceRoot = workspaceFolders[0].uri.fsPath;
        
        // Проверяем существование файла ./run
        const runFilePath = path.join(workspaceRoot, 'run');
        try {
            await vscode.workspace.fs.stat(vscode.Uri.file(runFilePath));
        } catch (error) {
            vscode.window.showErrorMessage('Файл ./run не найден в корне проекта');
            return;
        }

        // Показываем индикатор прогресса
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Выполнение миграций',
            cancellable: false
        }, async (progress) => {
            try {
                progress.report({ increment: 0, message: "Применение миграций..." });
                
                // Выполняем команду программно
                const command = './run migration-apply';
                const { stdout, stderr } = await execAsync(command, { 
                    cwd: workspaceRoot,
                    timeout: 60000 // 60 секунд timeout для миграций
                });

                progress.report({ increment: 100, message: "Готово!" });

                // Выводим результат команды в консоль для отладки
                if (stdout) {
                    console.log('Migration apply output:', stdout);
                }
                if (stderr) {
                    console.error('Migration apply stderr:', stderr);
                }
                
                vscode.window.showInformationMessage('Миграции успешно применены!');

            } catch (error) {
                console.error('Ошибка выполнения миграций:', error);
                
                // Определяем тип ошибки для более понятного сообщения
                let errorMessage = `Ошибка при выполнении миграций: ${error}`;
                
                if (error instanceof Error) {
                    if (error.message.includes('timeout')) {
                        errorMessage = 'Превышено время ожидания выполнения миграций (60 сек)';
                    } else if (error.message.includes('ENOENT')) {
                        errorMessage = 'Файл ./run не найден или не является исполняемым';
                    } else if (error.message.includes('permission denied')) {
                        errorMessage = 'Недостаточно прав для выполнения команды ./run';
                    }
                }
                
                vscode.window.showErrorMessage(errorMessage);
            }
        });

    } catch (error) {
        console.error('Ошибка при выполнении миграций:', error);
        vscode.window.showErrorMessage(`Ошибка при выполнении миграций: ${error}`);
    }
}

export async function rollbackMigration(): Promise<void> {
    try {
        // Получаем корневую папку проекта
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
            vscode.window.showErrorMessage('Не найдена корневая папка проекта');
            return;
        }

        const workspaceRoot = workspaceFolders[0].uri.fsPath;
        
        // Проверяем существование файла ./run
        const runFilePath = path.join(workspaceRoot, 'run');
        try {
            await vscode.workspace.fs.stat(vscode.Uri.file(runFilePath));
        } catch (error) {
            vscode.window.showErrorMessage('Файл ./run не найден в корне проекта');
            return;
        }

        // Показываем подтверждение перед откатом
        const confirmation = await vscode.window.showWarningMessage(
            'Вы уверены, что хотите откатить последнюю миграцию?',
            { modal: true },
            'Откатить',
            'Отмена'
        );

        if (confirmation !== 'Откатить') {
            return;
        }

        // Показываем индикатор прогресса
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Откат миграции',
            cancellable: false
        }, async (progress) => {
            try {
                progress.report({ increment: 0, message: "Откат последней миграции..." });
                
                // Выполняем команду программно
                const command = './run migration-rollback';
                const { stdout, stderr } = await execAsync(command, { 
                    cwd: workspaceRoot,
                    timeout: 60000 // 60 секунд timeout для отката
                });

                progress.report({ increment: 100, message: "Готово!" });

                // Выводим результат команды в консоль для отладки
                if (stdout) {
                    console.log('Migration rollback output:', stdout);
                }
                if (stderr) {
                    console.error('Migration rollback stderr:', stderr);
                }
                
                vscode.window.showInformationMessage('Последняя миграция успешно откачена!');

            } catch (error) {
                console.error('Ошибка отката миграции:', error);
                
                // Определяем тип ошибки для более понятного сообщения
                let errorMessage = `Ошибка при откате миграции: ${error}`;
                
                if (error instanceof Error) {
                    if (error.message.includes('timeout')) {
                        errorMessage = 'Превышено время ожидания отката миграции (60 сек)';
                    } else if (error.message.includes('ENOENT')) {
                        errorMessage = 'Файл ./run не найден или не является исполняемым';
                    } else if (error.message.includes('permission denied')) {
                        errorMessage = 'Недостаточно прав для выполнения команды ./run';
                    }
                }
                
                vscode.window.showErrorMessage(errorMessage);
            }
        });

    } catch (error) {
        console.error('Ошибка при откате миграции:', error);
        vscode.window.showErrorMessage(`Ошибка при откате миграции: ${error}`);
    }
}

/**
 * Поиск директорий с миграциями в ./migrations и всех её поддиректориях
 */
async function findMigrationDirectories(workspaceRoot: string): Promise<string[]> {
    const migrationsRoot = path.join(workspaceRoot, 'migrations');
    const existingDirs: string[] = [];
    
    try {
        // Проверяем существование корневой директории migrations
        await fs.promises.access(migrationsRoot);
        
        // Добавляем саму директорию migrations
        existingDirs.push(migrationsRoot);
        
        // Рекурсивно ищем все поддиректории
        const subdirectories = await findAllSubdirectories(migrationsRoot);
        existingDirs.push(...subdirectories);
        
    } catch (error) {
        // Директория migrations не существует
        console.log('Директория ./migrations не найдена');
    }

    return existingDirs;
}

/**
 * Рекурсивный поиск всех поддиректорий
 */
async function findAllSubdirectories(directory: string): Promise<string[]> {
    const subdirectories: string[] = [];
    
    try {
        const entries = await fs.promises.readdir(directory, { withFileTypes: true });
        
        for (const entry of entries) {
            if (entry.isDirectory()) {
                const fullPath = path.join(directory, entry.name);
                subdirectories.push(fullPath);
                
                // Рекурсивно ищем поддиректории в найденной директории
                const nestedDirs = await findAllSubdirectories(fullPath);
                subdirectories.push(...nestedDirs);
            }
        }
    } catch (error) {
        console.error(`Ошибка при чтении директории ${directory}:`, error);
    }
    
    return subdirectories;
}

/**
 * Поиск и открытие созданного файла миграции
 */
async function openCreatedMigrationFile(
    workspaceRoot: string,
    migrationDirs: string[],
    filesBefore: Set<string>,
    migrationName: string
): Promise<void> {
    try {
        // Сначала ищем новые файлы в известных директориях
        for (const dir of migrationDirs) {
            try {
                const files = await fs.promises.readdir(dir);
                for (const file of files) {
                    if (file.endsWith('.php')) {
                        const fullPath = path.join(dir, file);
                        if (!filesBefore.has(fullPath)) {
                            // Найден новый файл, проверяем что он содержит название миграции
                            if (file.toLowerCase().includes(migrationName.toLowerCase()) ||
                                await doesFileContainMigrationName(fullPath, migrationName)) {
                                await openFile(fullPath);
                                return;
                            }
                        }
                    }
                }
            } catch (error) {
                console.error(`Ошибка при чтении директории ${dir}:`, error);
            }
        }

        // Если не найдено в известных директориях, ищем по всему проекту
        await findAndOpenMigrationInWorkspace(workspaceRoot, migrationName);

    } catch (error) {
        console.error('Ошибка при поиске созданного файла миграции:', error);
    }
}

/**
 * Проверяет, содержит ли файл название миграции
 */
async function doesFileContainMigrationName(filePath: string, migrationName: string): Promise<boolean> {
    try {
        const content = await fs.promises.readFile(filePath, 'utf8');
        return content.toLowerCase().includes(migrationName.toLowerCase());
    } catch (error) {
        return false;
    }
}

/**
 * Поиск файла миграции в директории migrations
 */
async function findAndOpenMigrationInWorkspace(workspaceRoot: string, migrationName: string): Promise<void> {
    // Ищем только в директории migrations и её поддиректориях
    const pattern = `migrations/**/*${migrationName}*.php`;
    
    try {
        const files = await vscode.workspace.findFiles(pattern, '**/node_modules/**', 10);
        
        if (files.length > 0) {
            // Сортируем по времени создания и берем самый новый
            const fileStats = await Promise.all(
                files.map(async (file) => {
                    try {
                        const stat = await fs.promises.stat(file.fsPath);
                        return { file, mtime: stat.mtime };
                    } catch (error) {
                        return { file, mtime: new Date(0) };
                    }
                })
            );
            
            fileStats.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
            await openFile(fileStats[0].file.fsPath);
        } else {
            // Если не найдено по точному паттерну, попробуем более широкий поиск в migrations
            const broadPattern = `migrations/**/*.php`;
            const allMigrationFiles = await vscode.workspace.findFiles(broadPattern, '**/node_modules/**', 50);
            
            // Ищем файлы, созданные недавно (в последние 30 секунд)
            const recentFiles = [];
            const now = Date.now();
            
            for (const file of allMigrationFiles) {
                try {
                    const stat = await fs.promises.stat(file.fsPath);
                    const timeDiff = now - stat.mtime.getTime();
                    
                    // Файл создан в последние 30 секунд
                    if (timeDiff < 30000) {
                        recentFiles.push({ file, mtime: stat.mtime });
                    }
                } catch (error) {
                    // Игнорируем ошибки
                }
            }
            
            if (recentFiles.length > 0) {
                // Сортируем по времени и берем самый новый
                recentFiles.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
                await openFile(recentFiles[0].file.fsPath);
            }
        }
    } catch (error) {
        console.error('Ошибка при поиске файла миграции в workspace:', error);
    }
}

/**
 * Открывает файл в редакторе
 */
async function openFile(filePath: string): Promise<void> {
    try {
        const document = await vscode.workspace.openTextDocument(filePath);
        await vscode.window.showTextDocument(document);
        vscode.window.showInformationMessage(`Открыт файл миграции: ${path.basename(filePath)}`);
    } catch (error) {
        console.error('Ошибка при открытии файла:', error);
        vscode.window.showErrorMessage(`Не удалось открыть файл: ${filePath}`);
    }
}
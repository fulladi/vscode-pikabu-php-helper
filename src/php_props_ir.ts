import { FoundProperty } from "./php";

export function makePropertyIr(prop: FoundProperty): any {
	// Возвращаем только правую часть присваивания (значение для инициализации)
	return {
		kind: "call",
		what: {
			kind: "propertylookup",
			what: {
				kind: "call",
				what: { kind: "name", name: "di" },
				arguments: []
			},
			offset: { kind: "identifier", name: "get" }
		},
		arguments: [
			{
				kind: "classconstant",
				class: { kind: "name", name: getPropertyTypeName(prop) },
				name: "class"
			}
		]
	};
}

function getPropertyTypeName(prop: FoundProperty): string {
	// Попытаться извлечь имя типа из propertyNode
	if (prop.propertyNode && prop.propertyNode.type) {
		const type = prop.propertyNode.type;
		if (type.name) {
			return type.name;
		}
		if (typeof type === 'string') {
			return type;
		}
	}
	
	// Fallback к имени свойства с заглавной буквы
	return prop.name.charAt(0).toUpperCase() + prop.name.slice(1);
}

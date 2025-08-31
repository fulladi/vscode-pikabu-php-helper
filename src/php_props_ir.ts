import { FoundProperty } from "./php";

export function makePropertyIr(prop: FoundProperty): any {
	return {
		kind: "expressionstatement",
		expression: {
			kind: "assign",
			operator: "=",
			left: {
				kind: "propertylookup",
				what: {
					kind: "variable",
					name: "this"
				},
				offset: {
					kind: "identifier",
					name: prop.name,
				}
			},
			right: {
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
					class: { kind: "name", name: prop.propertyNode.type.name },
					name: "class"
				}
			]
			}
		}
	};
}

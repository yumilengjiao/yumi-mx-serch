const parameterLayout = {
        meta: {
                type: 'layout',
                fixable: 'whitespace',
                schema: [],
                messages: { vertical: '超过两个参数时，每个参数必须独占一行，使用八空格缩进。' },
        },
        create(context) {
                const source = context.sourceCode;
                function check(node) {
                        const parameters = node.params ?? node.arguments;
                        if (!parameters || parameters.length <= 2) return;
                        const first = parameters[0];
                        const last = parameters.at(-1);
                        const opening = source.getTokenBefore(first);
                        let closing = source.getTokenAfter(last);
                        if (closing.value === ',') closing = source.getTokenAfter(closing);
                        if (opening.value !== '(' || closing.value !== ')') return;
                        const line = source.lines[node.loc.start.line - 1];
                        const indent = /^ */u.exec(line)[0];
                        const gaps = parameters.map((parameter) => ({
                                start: source.getTokenBefore(parameter).range[1],
                                end: parameter.range[0],
                                expected: `\n${indent}        `,
                        }));
                        const beforeClosing = source.getTokenBefore(closing);
                        gaps.push({
                                start: beforeClosing.range[1],
                                end: closing.range[0],
                                expected: `\n${indent}`,
                        });
                        const invalid = gaps.filter((gap) => {
                                const text = source.text.slice(gap.start, gap.end);
                                return /^\s*$/u.test(text) && text !== gap.expected;
                        });
                        if (invalid.length === 0) return;
                        context.report({
                                node,
                                messageId: 'vertical',
                                fix: (fixer) =>
                                        invalid.map((gap) =>
                                                fixer.replaceTextRange(
                                                        [gap.start, gap.end],
                                                        gap.expected,
                                                ),
                                        ),
                        });
                }
                return {
                        FunctionDeclaration: check,
                        FunctionExpression: check,
                        ArrowFunctionExpression: check,
                        CallExpression: check,
                        NewExpression: check,
                        TSDeclareFunction: check,
                        TSMethodSignature: check,
                        TSFunctionType: check,
                };
        },
};

export const projectStyle = { rules: { 'vertical-parameters': parameterLayout } };

// 故意复用内置课程、章、节名和原样题 ID，检验隔离。
export function fixtureChapter(subject = "数学", id = "math") {
  return {
    subject: { id, title: subject },
    source: { id: "workbook", title: "练习册" },
    course: { id: "calculus", title: "高等数学" },
    chapter: { id: "limits", title: "函数极限", number: 1 },
    revision: 1,
    verified: true,
    sections: [
      {
        id: "point",
        title: "函数在一点的极限",
        page: 12,
        lesson: {
          title: subject + "中的倍数",
          idea: "两个相同的数相加。",
          rule: "$x+x=2x$",
          example: "求 $5+5$。",
          steps: ["把它写成乘法。", "$2\\times5=10$"],
          check: "零的两倍是多少？",
          answer: "零。",
        },
      },
    ],
    questions: [
      {
        id: "root.v1",
        section: "point",
        page: 13,
        title: "选择正确的和",
        formula: "4+4",
        kind: "choice",
        options: ["4", "6", "8", "10"],
        key: "C",
        steps: [{ text: "想一想四的两倍。", formula: "2 \\times 4" }],
        solution: "四加四得八。",
      },
    ],
  };
}

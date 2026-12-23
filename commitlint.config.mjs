export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    // Bodies here are unwrapped paragraphs.
    "body-max-line-length": [0],
    "footer-max-line-length": [0],
    // Subjects may start with a name such as TanStack.
    "subject-case": [0],
  },
};

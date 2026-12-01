# 🔍 Code Review Report

## Summary

| Metric | Value |
|--------|-------|
| **Overall Score** | 15/100 |
| **Files Reviewed** | 1 |
| **Critical Issues** | 3 |
| **High Priority Tests** | 15 |
| **Refactoring Opportunities** | 7 |

## 🎯 Top Recommendations

1. 🚨 **Security**: All three new functions (searchTodos, searchTodosByStatus, getTodosByUser) contain critical SQL injection vulnerabilities through string interpolation/concatenation. This creates severe risks: data exfiltration, unauthorized data access across users, potential data manipulation, and system compromise. These must be fixed immediately by converting to parameterized queries before any merge.
   - Files: src/todo.ts

2. 🚨 **Testing**: Zero test coverage for the three new functions. At minimum, tests covering SQL injection attack vectors, input validation edge cases, error handling, and authorization scenarios must be implemented before production deployment.
   - Files: src/todo.ts

3. ⚠️ **Type Safety**: searchTodosByStatus() has a type safety bug where the return type annotation declares Promise<Todo[]> but the code returns Todo[][] (double array). Additionally, missing input validation for all three functions around parameter types and formats.
   - Files: src/todo.ts

4. ⚠️ **Error Handling**: None of the three functions implement error handling. Database errors will propagate unhandled, potentially exposing sensitive schema information. Implement try-catch blocks with custom error types and appropriate logging.
   - Files: src/todo.ts

5. 📝 **Code Quality**: Significant code duplication across all three functions in the query execution pattern. Extract common logic into a reusable executeQuery<T>() helper function to ensure consistent error handling, logging, and reduce maintenance burden.
   - Files: src/todo.ts

## 📁 File Details

### 📄 `src/todo.ts`

**Quality Score:** 15/100 | **Coverage:** ~0%

#### Issues (11)
  - Line 118: `critical` SQL Injection vulnerability in searchTodos() - Direct template literal string interpolation of user-supplied 'keyword' parameter in SQL LIKE clause. Attacker can inject arbitrary SQL commands or escape the query context.
  - Line 127: `critical` SQL Injection vulnerability in searchTodosByStatus() - Direct string concatenation of 'completed' parameter without escaping. Query vulnerable to injection attacks like `1 OR 1=1` bypassing filters.
  - Line 135: `critical` SQL Injection vulnerability in getTodosByUser() - Template literal interpolation of 'userId' parameter in JOIN WHERE clause. Enables authorization bypass allowing attackers to access other users' todos.

  *...and 8 more*

#### Test Gaps (15)
  - `searchTodos(keyword: string)` (critical priority)
  - `searchTodos() - empty string` (critical priority)

  *...and 13 more*

#### Refactoring Opportunities (7)
  - **extract-function**: Extract common query execution pattern used by all three functions into a reusable executeQuery<T>() helper function. All three functions repeat the same pattern: construct SQL, call db.query(), return result.rows, with no error handling.
  - **modernize**: Refactor to use parameterized queries instead of template literal string interpolation. This eliminates SQL injection vulnerability where user-supplied keyword is embedded directly in SQL.

  *...and 5 more*

---

*Generated at 2026-12-01T00:00:00Z • Duration: 45000ms*

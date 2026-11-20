- **Context** – 
 -Act as QA engineer preparing to test the login page at https://app.vwo.com/. For this exercise, assume the approved requirements are:

- Registered users can log in with valid credentials.
- Invalid credentials must not grant access.
- Email and password are mandatory.
- Successful login opens the authenticated dashboard.

**Limits:**
 - Cover only the login module: valid login, invalid credentials, empty fields, and access to the dashboard after login.
- Include positive, negative, and boundary cases only where the supplied requirements support them.
- Do not invent password rules, exact error messages, or session timeouts.
- Mark unspecified behavior as "Requires clarification."
- Label any proposed criteria as recommendations.
- Use clear language.

**Examples:**

**Action:**

Create functional test cases for the login page of https://app.vwo.com/ that cover:

1. Valid login with registered credentials.
2. Invalid credentials (wrong email, wrong password, unregistered user).
3. Empty fields (email empty, password empty, both empty).
4. Access to the authenticated dashboard after successful login.

**Review:**

Before giving the final output:

- Check that every test case traces back to one of the approved requirements.
- Remove duplicate or overlapping test cases.
- Confirm that no password rules, error messages, or session timeouts were assumed.
- Confirm that all unspecified behavior is marked "Requires clarification."
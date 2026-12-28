import { test, expect } from '@playwright/test';

test.describe('Flujos críticos de Huellitas', () => {
  test('1. Carga el muro comunitario sin errores de consola críticos', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.locator('app-navbar')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('2. Navega al formulario de inicio de sesión', async ({ page }) => {
    await page.goto('/auth/login');
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('3. Protege rutas privadas redirigiendo a login sin sesión', async ({ page }) => {
    await page.goto('/perfil');
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test('4. Flujo de publicación accesible desde muro (requiere sesión para abrir modal)', async ({ page }) => {
    await page.goto('/');
    const publishButton = page.getByRole('button', { name: /publicar|reportar/i }).first();
    await expect(publishButton).toBeVisible();
    await publishButton.click();
    await expect(page).toHaveURL(/\/auth\/login/);
  });
});

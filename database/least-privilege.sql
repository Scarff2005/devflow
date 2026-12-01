-- ============================================================================
-- DevFlow - optional least-privilege SQL Server configuration
-- ----------------------------------------------------------------------------
-- Run this manually as a sysadmin on the DevFlow database. It is NOT executed
-- by the application and it does not contain real credentials.
--
-- What it does:
--   1. Creates a migration login (db_owner on DevFlow only) for Flyway.
--   2. Removes db_owner from the runtime login.
--   3. Grants the runtime login only read/write data permissions.
--
-- Replace the password placeholder below with a strong, unique password and
-- put the same value in backend/.env as DB_MIGRATION_PASSWORD. Never commit
-- that file or the resolved password.
--
-- Example:
--   sqlcmd -S ".\SQLEXPRESS" -E -C -d DevFlow -i database\least-privilege.sql
-- ============================================================================

:setvar MigrationPassword "REPLACE_WITH_A_STRONG_MIGRATION_PASSWORD"

USE [master];
GO
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'devflow_migrator')
BEGIN
    CREATE LOGIN [devflow_migrator]
        WITH PASSWORD = N'$(MigrationPassword)', CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;
END
ELSE
BEGIN
    ALTER LOGIN [devflow_migrator]
        WITH PASSWORD = N'$(MigrationPassword)', CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;
    ALTER LOGIN [devflow_migrator] ENABLE;
END
GO

USE [DevFlow];
GO
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'devflow_migrator')
BEGIN
    CREATE USER [devflow_migrator] FOR LOGIN [devflow_migrator];
END
ALTER ROLE [db_owner] ADD MEMBER [devflow_migrator];
GO

-- Runtime login: data-only permissions.
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'devflow_app')
BEGIN
    CREATE USER [devflow_app] FOR LOGIN [devflow_app];
END
IF IS_ROLEMEMBER('db_owner', 'devflow_app') = 1
BEGIN
    ALTER ROLE [db_owner] DROP MEMBER [devflow_app];
END
IF IS_ROLEMEMBER('db_datareader', 'devflow_app') = 0
BEGIN
    ALTER ROLE [db_datareader] ADD MEMBER [devflow_app];
END
IF IS_ROLEMEMBER('db_datawriter', 'devflow_app') = 0
BEGIN
    ALTER ROLE [db_datawriter] ADD MEMBER [devflow_app];
END
GO

PRINT 'DevFlow least-privilege roles applied. Set DB_MIGRATION_USERNAME=devflow_migrator and DB_MIGRATION_PASSWORD in backend/.env.';
GO

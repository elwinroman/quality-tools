--================================================================
-- v3 / 01_MD.sql
--
-- Auditoría: metadatos de sesión en las tablas de auditoría.
--
-- 1) Renombra dbo.LogBusqueda -> dbo.AuditoriaBusqueda y
--    dbo.LogAcceso    -> dbo.AuditoriaAcceso (nombres que describen
--    lo que registran: búsquedas y accesos/login).
--
-- 2) Agrega cSessionId, cUserAgent y cIp a ambas tablas para poder
--    correlacionar cada registro con la sesión/device que lo originó.
--
-- No rompiente e idempotente:
--   - El rename se omite si el destino ya existe.
--   - Las columnas se agregan solo si no existen (COL_LENGTH).
--   - AuditoriaAcceso se crea de cero solo cuando la base no tiene
--     ni LogAcceso ni AuditoriaAcceso (setup fresco, porque
--     v1/01_MD.sql ya no crea LogAcceso).
--
-- Requiere: LogBusqueda creado por v1/01_MD.sql.
--================================================================
USE SI_BDSqlSnapMonitor;
GO

SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;

------------------------------------------------------------------
-- 1) Renombrar tablas de auditoría (conserva los datos existentes).
--
-- Nota: sp_rename no reescribe las extended properties que mencionan
-- el nombre viejo (level1name); la documentación de las columnas
-- queda apuntando al objeto (por object_id) con el texto antiguo.
------------------------------------------------------------------
IF OBJECT_ID('dbo.LogBusqueda', 'U') IS NOT NULL
   AND OBJECT_ID('dbo.AuditoriaBusqueda', 'U') IS NULL
BEGIN
	EXEC sp_rename 'dbo.LogBusqueda', 'AuditoriaBusqueda';
END

IF OBJECT_ID('dbo.LogAcceso', 'U') IS NOT NULL
   AND OBJECT_ID('dbo.AuditoriaAcceso', 'U') IS NULL
BEGIN
	EXEC sp_rename 'dbo.LogAcceso', 'AuditoriaAcceso';
END

------------------------------------------------------------------
-- 2) Metadatos de sesión en AuditoriaBusqueda.
------------------------------------------------------------------
IF COL_LENGTH('dbo.AuditoriaBusqueda', 'cSessionId') IS NULL
	ALTER TABLE dbo.AuditoriaBusqueda ADD cSessionId VARCHAR(64) NULL;   -- base64url (22 chars)

IF COL_LENGTH('dbo.AuditoriaBusqueda', 'cUserAgent') IS NULL
	ALTER TABLE dbo.AuditoriaBusqueda ADD cUserAgent VARCHAR(512) NULL;  -- recortado en la app a 512

IF COL_LENGTH('dbo.AuditoriaBusqueda', 'cIp') IS NULL
	ALTER TABLE dbo.AuditoriaBusqueda ADD cIp VARCHAR(45) NULL;          -- IPv6 máximo 45 chars

------------------------------------------------------------------
-- 3) Metadatos de sesión en AuditoriaAcceso.
------------------------------------------------------------------
IF COL_LENGTH('dbo.AuditoriaAcceso', 'cSessionId') IS NULL
	ALTER TABLE dbo.AuditoriaAcceso ADD cSessionId VARCHAR(64) NULL;

IF COL_LENGTH('dbo.AuditoriaAcceso', 'cUserAgent') IS NULL
	ALTER TABLE dbo.AuditoriaAcceso ADD cUserAgent VARCHAR(512) NULL;

IF COL_LENGTH('dbo.AuditoriaAcceso', 'cIp') IS NULL
	ALTER TABLE dbo.AuditoriaAcceso ADD cIp VARCHAR(45) NULL;

------------------------------------------------------------------
-- 4) Setup fresco: si no existe ninguna de las dos, crea
--    AuditoriaAcceso con el esquema original + metadatos.
------------------------------------------------------------------
IF OBJECT_ID('dbo.AuditoriaAcceso', 'U') IS NULL
   AND OBJECT_ID('dbo.LogAcceso', 'U') IS NULL
BEGIN
	CREATE TABLE dbo.AuditoriaAcceso (
		idLogAcceso INT IDENTITY(1,1) NOT NULL
			CONSTRAINT PK_AuditoriaAcceso PRIMARY KEY,
		idUsuario   INT NOT NULL,
		cDatabase   VARCHAR(64) NOT NULL,
		dFechaAcceso DATETIME NOT NULL,
		cSessionId  VARCHAR(64) NULL,
		cUserAgent  VARCHAR(512) NULL,
		cIp         VARCHAR(45) NULL
	);
END

COMMIT TRANSACTION;
GO

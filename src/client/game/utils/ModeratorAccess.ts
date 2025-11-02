/**
 * Moderator Access Control Utility
 * Handles moderator permission checking and access control
 */

export interface ModeratorPermissions {
  canCreatePuzzles: boolean;
  canConfigurePuzzles: boolean;
  canManagePuzzles: boolean;
  canResolveChallenges: boolean;
  canValidateSolutions: boolean;
}

export interface UserContext {
  userId: string;
  username: string;
  isModerator: boolean;
  permissions?: ModeratorPermissions;
}

export class ModeratorAccess {
  private static instance: ModeratorAccess;
  private userContext: UserContext | null = null;

  private constructor() {}

  public static getInstance(): ModeratorAccess {
    if (!ModeratorAccess.instance) {
      ModeratorAccess.instance = new ModeratorAccess();
    }
    return ModeratorAccess.instance;
  }

  /**
   * Initialize moderator access with user context
   */
  public async initialize(): Promise<void> {
    try {
      // In a real Devvit app, this would get user context from the Reddit API
      // For now, we'll simulate this with a mock implementation
      this.userContext = await this.fetchUserContext();
    } catch (error) {
      console.error('Failed to initialize moderator access:', error);
      this.userContext = null;
    }
  }

  /**
   * Check if current user is a moderator
   */
  public isModerator(): boolean {
    return this.userContext?.isModerator ?? false;
  }

  /**
   * Check if current user has specific permission
   */
  public hasPermission(permission: keyof ModeratorPermissions): boolean {
    if (!this.isModerator()) {
      return false;
    }

    const permissions = this.userContext?.permissions;
    if (!permissions) {
      // Default permissions for moderators
      return true;
    }

    return permissions[permission] ?? false;
  }

  /**
   * Get current user context
   */
  public getUserContext(): UserContext | null {
    return this.userContext;
  }

  /**
   * Check if user can configure puzzles
   */
  public canConfigurePuzzles(): boolean {
    return this.hasPermission('canConfigurePuzzles');
  }

  /**
   * Check if user can create puzzles
   */
  public canCreatePuzzles(): boolean {
    return this.hasPermission('canCreatePuzzles');
  }

  /**
   * Check if user can manage puzzles (view all, change status, etc.)
   */
  public canManagePuzzles(): boolean {
    return this.hasPermission('canManagePuzzles');
  }

  /**
   * Check if user can resolve move challenges
   */
  public canResolveChallenges(): boolean {
    return this.hasPermission('canResolveChallenges');
  }

  /**
   * Check if user can validate puzzle solutions
   */
  public canValidateSolutions(): boolean {
    return this.hasPermission('canValidateSolutions');
  }

  /**
   * Check if user can approve solutions (subset of validation)
   */
  public canApproveSolutions(): boolean {
    return this.hasPermission('canValidateSolutions') && this.hasPermission('canManagePuzzles');
  }

  /**
   * Get user-friendly error message for access denied
   */
  public getAccessDeniedMessage(action: string): string {
    if (!this.userContext) {
      return 'Please log in to perform this action.';
    }

    if (!this.isModerator()) {
      return `Only moderators can ${action}. Contact a moderator if you need access.`;
    }

    return `You don't have permission to ${action}. Contact an administrator for access.`;
  }

  /**
   * Validate moderator action with user feedback
   */
  public validateModeratorAction(
    action: keyof ModeratorPermissions,
    actionDescription: string
  ): { allowed: boolean; message?: string } {
    if (!this.userContext) {
      return {
        allowed: false,
        message: this.getAccessDeniedMessage(actionDescription),
      };
    }

    if (!this.hasPermission(action)) {
      return {
        allowed: false,
        message: this.getAccessDeniedMessage(actionDescription),
      };
    }

    return { allowed: true };
  }

  /**
   * Mock implementation - in real app, this would call Devvit APIs
   */
  private async fetchUserContext(): Promise<UserContext> {
    // In a real Devvit application, this would:
    // 1. Get current user from Reddit context
    // 2. Check if user is a moderator of the current subreddit
    // 3. Get user's specific permissions

    // Mock implementation for development
    return new Promise((resolve) => {
      setTimeout(() => {
        // Simulate API call delay
        const mockUser: UserContext = {
          userId: 'mock_user_123',
          username: 'MockModerator',
          isModerator: true, // Set to true for testing, false for regular users
          permissions: {
            canCreatePuzzles: true,
            canConfigurePuzzles: true,
            canManagePuzzles: true,
            canResolveChallenges: true,
            canValidateSolutions: true,
          },
        };
        resolve(mockUser);
      }, 100);
    });
  }

  /**
   * Update user context (for testing or when permissions change)
   */
  public updateUserContext(userContext: UserContext): void {
    this.userContext = userContext;
  }

  /**
   * Clear user context (logout)
   */
  public clearUserContext(): void {
    this.userContext = null;
  }
}

/**
 * Convenience function to get moderator access instance
 */
export function getModeratorAccess(): ModeratorAccess {
  return ModeratorAccess.getInstance();
}

/**
 * Decorator for moderator-only methods
 */
export function requireModerator(
  target: any,
  propertyName: string,
  descriptor: PropertyDescriptor
) {
  const method = descriptor.value;

  descriptor.value = function (...args: any[]) {
    const moderatorAccess = getModeratorAccess();

    if (!moderatorAccess.isModerator()) {
      throw new Error(moderatorAccess.getAccessDeniedMessage('perform this action'));
    }

    return method.apply(this, args);
  };
}

/**
 * Decorator for specific permission requirements
 */
export function requirePermission(permission: keyof ModeratorPermissions) {
  return function (target: any, propertyName: string, descriptor: PropertyDescriptor) {
    const method = descriptor.value;

    descriptor.value = function (...args: any[]) {
      const moderatorAccess = getModeratorAccess();

      if (!moderatorAccess.hasPermission(permission)) {
        throw new Error(
          moderatorAccess.getAccessDeniedMessage(`perform this action (requires ${permission})`)
        );
      }

      return method.apply(this, args);
    };
  };
}

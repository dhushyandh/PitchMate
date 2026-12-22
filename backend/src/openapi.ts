import {timingSafeEqual} from 'node:crypto';
import express, {type NextFunction, type Request, type Response, type Router} from 'express';

const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: {$ref: '#/components/schemas/ErrorResponse'}
    }
  }
});

const bearerSecurity = [{bearerAuth: []}];

export function buildOpenApiSpec(version = '0.21.0') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Pitchmate API',
      version,
      description:
        'Production-oriented local cricket scoring API with collaborative representative handover, read-only spectator scorecards, registered player identities, and version-checked atomic updates.'
    },
    servers: [{url: '/', description: 'Current host'}],
    tags: [
      {name: 'Health', description: 'Liveness and database readiness probes'},
      {name: 'Public', description: 'Credential-gated read-only spectator endpoints'},
      {name: 'Cricket', description: 'Authenticated player profiles and registered teams'},
      {name: 'Backup', description: 'Authenticated personal record synchronization'},
      {name: 'Matches', description: 'Shared match creation, recovery, invitations, scoring, and verification'}
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Supabase Auth access token'
        },
        viewerCredential: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Viewer-Credential',
          description: 'Read-only spectator token or 8-digit PIN'
        }
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          required: ['error'],
          properties: {error: {type: 'string', example: 'Invalid request'}}
        },
        HealthResponse: {
          type: 'object',
          required: ['status', 'cloudConfigured', 'version'],
          properties: {
            status: {type: 'string', example: 'ok'},
            cloudConfigured: {type: 'boolean', example: true},
            version: {type: 'string', example: version}
          }
        },
        ReadinessResponse: {
          type: 'object',
          required: ['status', 'database', 'version'],
          properties: {
            status: {type: 'string', example: 'ready'},
            database: {type: 'string', example: 'ok'},
            version: {type: 'string', example: version}
          }
        },
        Team: {
          type: 'object',
          required: ['id', 'name', 'players'],
          properties: {
            id: {type: 'string', example: 'team-a'},
            name: {type: 'string', example: 'Kings XI'},
            players: {type: 'array', maxItems: 30, items: {type: 'string'}, example: ['Aarav', 'Rohan', 'Vikram']}
          }
        },
        MatchConfig: {
          type: 'object',
          required: ['id', 'teams', 'overs', 'playersPerSide', 'battingFirst', 'ground', 'createdAt'],
          properties: {
            id: {type: 'string', example: 'match-uuid-1'},
            teams: {type: 'array', minItems: 2, maxItems: 2, items: {$ref: '#/components/schemas/Team'}},
            overs: {type: 'integer', minimum: 1, maximum: 100, example: 6},
            playersPerSide: {type: 'integer', minimum: 2, maximum: 30, example: 11},
            battingFirst: {type: 'integer', enum: [0, 1], example: 0},
            ground: {type: 'string', maxLength: 150, example: 'Central Park'},
            createdAt: {type: 'string', maxLength: 40, example: '2026-12-20T10:00:00.000Z'}
          }
        },
        ScoringCommand: {
          oneOf: [
            {
              type: 'object',
              required: ['type', 'striker', 'nonStriker', 'bowler'],
              properties: {
                type: {const: 'start'},
                striker: {type: 'string'},
                nonStriker: {type: 'string'},
                bowler: {type: 'string'}
              }
            },
            {
              type: 'object',
              required: ['type', 'runs'],
              properties: {
                type: {const: 'delivery'},
                runs: {type: 'integer', minimum: 0, maximum: 7},
                extra: {type: 'string', enum: ['wide', 'no-ball', 'bye', 'leg-bye']},
                dismissal: {type: 'string', enum: ['bowled', 'caught', 'lbw', 'run-out', 'stumped', 'hit-wicket']},
                outBatter: {type: 'string', enum: ['striker', 'nonStriker'], description: 'Legacy run-out end selection'},
                dismissedBatter: {type: 'string', description: 'Exact active batter name for a run-out'},
                crossed: {type: 'boolean', description: 'Batters crossed on the unfinished run'}
              }
            },
            {
              type: 'object',
              required: ['type', 'name'],
              properties: {type: {const: 'new-batter'}, name: {type: 'string'}}
            },
            {
              type: 'object',
              required: ['type', 'name'],
              properties: {type: {const: 'new-bowler'}, name: {type: 'string'}}
            },
            {
              type: 'object',
              required: ['type'],
              properties: {type: {const: 'swap'}}
            }
          ]
        },
        CricketProfile: {
          type: 'object',
          required: ['displayName', 'role', 'battingHand', 'bowlingStyle', 'location'],
          properties: {
            displayName: {type: 'string', maxLength: 70, example: 'Aarav Sharma'},
            role: {type: 'string', enum: ['Batter', 'Bowler', 'All-rounder', 'Wicket-keeper']},
            battingHand: {type: 'string', enum: ['Right-handed', 'Left-handed', 'Not set']},
            bowlingStyle: {type: 'string', maxLength: 70, example: 'Right-arm medium'},
            location: {type: 'string', maxLength: 80, example: 'Bengaluru'}
          }
        },
        VersionedChange: {
          type: 'object',
          required: ['expectedVersion', 'scoringEpoch'],
          properties: {
            expectedVersion: {type: 'integer', minimum: 0},
            scoringEpoch: {type: 'integer', minimum: 0}
          }
        },
        SharedSnapshot: {
          type: 'object',
          required: ['matchId', 'config', 'events', 'scorecard', 'version', 'scoringEpoch', 'access'],
          properties: {
            matchId: {type: 'string'},
            config: {$ref: '#/components/schemas/MatchConfig'},
            events: {type: 'array', items: {type: 'object'}},
            scorecard: {type: 'object'},
            version: {type: 'integer'},
            scoringEpoch: {type: 'integer'},
            access: {
              type: 'object',
              properties: {
                role: {type: 'string', enum: ['active-scorer', 'representative', 'viewer']},
                side: {type: ['integer', 'null'], enum: [0, 1, null]},
                activeSide: {type: ['integer', 'null'], enum: [0, 1, null]},
                canFallback: {type: 'boolean'},
                representativeAConnected: {type: 'boolean'},
                representativeBConnected: {type: 'boolean'},
                firstInningsConfirmed: {type: 'boolean'},
                canConfirmInnings: {type: 'boolean'},
                canUndo: {type: 'boolean'},
                correctionCount: {type: 'integer'},
                confirmed: {type: 'boolean'},
                verified: {type: 'boolean'}
              }
            }
          }
        }
      }
    },
    paths: {
      '/api/v1/account/deletion': {
        get:{summary:'Current account deletion request',security:bearerSecurity,responses:{200:{description:'Request or null'},401:errorResponse('Sign in required')}},
        post:{summary:'Submit an explicit account deletion request',security:bearerSecurity,requestBody:{required:true,content:{'application/json':{schema:{type:'object',required:['confirm'],additionalProperties:false,properties:{confirm:{const:'DELETE'}}}}}},responses:{202:{description:'Pending operator review'},400:errorResponse('Invalid request'),401:errorResponse('Sign in required')}}
      },
      '/tournament/{id}': {get:{tags:['Public'],summary:'Read-only public tournament browser page',parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}}],responses:{200:{description:'Spectator HTML'}}}},
      '/api/v1/public/tournaments/{id}': {get:{tags:['Public'],summary:'Public compact fixture scores, standings and leaders',parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}}],responses:{200:{description:'Public tournament snapshot'},404:errorResponse('Not published')}}},
      '/api/v1/live-tournaments': {
        get:{tags:['Tournaments'],summary:'List organized and assigned tournaments',security:bearerSecurity,parameters:[{name:'offset',in:'query',schema:{type:'integer',minimum:0}}],responses:{200:{description:'Up to 50 tournaments'}}},
        post:{tags:['Tournaments'],summary:'Publish a local tournament snapshot (idempotent per owner/source)',security:bearerSecurity,requestBody:{required:true,content:{'application/json':{schema:{type:'object',required:['tournament','matches'],properties:{tournament:{type:'object'},matches:{type:'array',items:{type:'object'}}}}}}},responses:{201:{description:'Live tournament detail'},400:errorResponse('Invalid data'),409:errorResponse('Fixture conflict')}}
      },
      '/api/v1/live-tournaments/{id}': {get:{tags:['Tournaments'],summary:'Tournament detail for organizer or assigned scorer',security:bearerSecurity,parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}}],responses:{200:{description:'Tournament detail'},404:errorResponse('Not found')}}},
      '/api/v1/live-tournaments/{id}/visibility': {post:{tags:['Tournaments'],summary:'Enable or hide public link (organizer only)',security:bearerSecurity,parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}}],requestBody:{required:true,content:{'application/json':{schema:{type:'object',required:['revision','published'],properties:{revision:{type:'integer'},published:{type:'boolean'}}}}}},responses:{200:{description:'Tournament detail'},403:errorResponse('Organizer required'),409:errorResponse('Revision conflict')}}},
      ...Object.fromEntries((['invite','join','revoke','configure','start','match','events','undo'] as const).map(action=>['/api/v1/live-tournaments/{id}/fixtures/{fixture}/'+action,{
        [action==='match'?'get':'post']:{tags:['Tournaments'],summary:({invite:'Create a one-use fixture scorer invitation (organizer)',join:'Claim fixture scorer access using a code',revoke:'Revoke scorer and invitation (organizer)',configure:'Schedule or resolve fixture (organizer)',start:'Start fixture scorecard (active scorer)',match:'Read fixture scorecard (organizer or assigned scorer)',events:'Apply versioned scoring command (active scorer)',undo:'Undo exact last event (active scorer)'})[action],security:bearerSecurity,parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}},{name:'fixture',in:'path',required:true,schema:{type:'string'}}],responses:{200:{description:'Updated fixture or tournament'},403:errorResponse('Permission denied'),409:errorResponse('Fixture changed')}}
      }])),
      '/api/v1/backups': {
        get: {tags:['Backup'],summary:'List private backup record revisions (up to 50)',security:bearerSecurity,
          parameters:[{name:'after',in:'query',schema:{type:'string'},description:'Opaque next cursor from prior page'}],
          responses:{200:{description:'Record heads and next cursor'},401:errorResponse('Sign in required')}}
      },
      '/api/v1/backups/{key}': {
        parameters:[{name:'key',in:'path',required:true,schema:{type:'string'}}],
        get:{tags:['Backup'],summary:'Read a private record',security:bearerSecurity,responses:{200:{description:'Record, version and last updated time'},404:errorResponse('Not found')}},
        put:{tags:['Backup'],summary:'Save a personal record with revision check',security:bearerSecurity,
          requestBody:{required:true,content:{'application/json':{schema:{type:'object',required:['record','expectedVersion'],properties:{expectedVersion:{type:'integer',minimum:0},record:{type:'object',description:'One local match, squad, tournament, identity link or local profile name'}}}}}},
          responses:{200:{description:'Saved record and version'},400:errorResponse('Invalid request'),409:errorResponse('Backup conflict')}}
      },
      '/watch/{id}': {get:{tags:['Public'],summary:'Read-only browser scorecard; requires viewer invite in URL fragment',parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}}],responses:{200:{description:'Static viewer HTML; credential sent separately to spectator API'}}}},

      '/health': {
        get: {
          tags: ['Health'],
          summary: 'Liveness probe',
          responses: {
            '200': {
              description: 'Service is alive',
              content: {'application/json': {schema: {$ref: '#/components/schemas/HealthResponse'}}}
            }
          }
        }
      },
      '/ready': {
        get: {
          tags: ['Health'],
          summary: 'Database readiness probe',
          responses: {
            '200': {
              description: 'Service and database are ready',
              content: {'application/json': {schema: {$ref: '#/components/schemas/ReadinessResponse'}}}
            },
            '503': errorResponse('Cloud configuration missing or database unavailable')
          }
        }
      },
      '/api/v1/public/matches/{id}': {
        get: {
          tags: ['Public'],
          summary: 'Read-only spectator scorecard',
          security: [{viewerCredential: []}],
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          responses: {
            '200': {description: 'Sanitized spectator snapshot'},
            '400': errorResponse('Viewer credential required'),
            '403': errorResponse('Invalid or expired invitation'),
            '404': errorResponse('Match not found'),
            '429': errorResponse('Rate limit exceeded'),
            '503': errorResponse('Cloud configuration required')
          }
        }
      },
      '/api/v1/cricket/profile': {
        get: {
          tags: ['Cricket'],
          summary: 'Get authenticated player profile, teams, and verified career stats',
          security: bearerSecurity,
          responses: {'200': {description: 'Player page'}, '401': errorResponse('Unauthorized'), '503': errorResponse('Not configured')}
        },
        put: {
          tags: ['Cricket'],
          summary: 'Create or update authenticated player profile',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: {'application/json': {schema: {$ref: '#/components/schemas/CricketProfile'}}}
          },
          responses: {'200': {description: 'Saved profile'}, '400': errorResponse('Invalid request'), '401': errorResponse('Unauthorized')}
        }
      },
      '/api/v1/cricket/teams': {
        get: {
          tags: ['Cricket'],
          summary: 'List registered teams for the authenticated player',
          security: bearerSecurity,
          responses: {'200': {description: 'Registered teams'}, '401': errorResponse('Unauthorized')}
        },
        post: {
          tags: ['Cricket'],
          summary: 'Create a registered team and return its initial 12-char invite code',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: {'application/json': {schema: {type: 'object', required: ['name'], properties: {name: {type: 'string', maxLength: 70}}}}}
          },
          responses: {'201': {description: 'Created team and code'}, '400': errorResponse('Invalid request'), '409': errorResponse('Save your cricket profile first.')}
        }
      },
      '/api/v1/cricket/teams/lookup': {
        post: {
          tags: ['Cricket'],
          summary: 'Look up a registered team by its 12-character hex code without joining',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: {'application/json': {schema: {type: 'object', required: ['code'], properties: {code: {type: 'string', pattern: '^[0-9a-f]{12}$'}}}}}
          },
          responses: {'200': {description: 'Team summary'}, '404': errorResponse('Invalid team code'), '429': errorResponse('Rate limit exceeded')}
        }
      },
      '/api/v1/cricket/teams/join': {
        post: {
          tags: ['Cricket'],
          summary: 'Join a registered team using its 12-character hex code (idempotent, max 30 members)',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: {'application/json': {schema: {type: 'object', required: ['code'], properties: {code: {type: 'string', pattern: '^[0-9a-f]{12}$'}}}}}
          },
          responses: {'200': {description: 'Joined team summary'}, '404': errorResponse('Invalid team code'), '409': errorResponse('Team full or profile missing')}
        }
      },
      '/api/v1/cricket/teams/{id}': {
        get: {
          tags: ['Cricket'],
          summary: 'Get a registered team the user belongs to',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string', example: 'club:00000000-0000-0000-0000-000000000000'}}],
          responses: {'200': {description: 'Team summary'}, '404': errorResponse('Team not found')}
        }
      },
      '/api/v1/cricket/teams/{id}/code': {
        post: {
          tags: ['Cricket'],
          summary: 'Rotate team invitation code (owner only)',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          responses: {'200': {description: 'New code'}, '403': errorResponse('Only the team owner can create a new code.'), '404': errorResponse('Team not found')}
        }
      },
      '/api/v1/cricket/teams/{id}/rename': {
        post: {tags:['Cricket'],summary:'Rename a registered team (owner only)',security:bearerSecurity,
          parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}}],
          requestBody:{required:true,content:{'application/json':{schema:{type:'object',required:['name'],properties:{name:{type:'string',maxLength:70}}}}}},
          responses:{'200':{description:'Updated team'},'403':errorResponse('Owner required')}}
      },
      '/api/v1/cricket/teams/{id}/remove-member': {
        post: {tags:['Cricket'],summary:'Remove a non-owner member (owner only)',security:bearerSecurity,
          parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}}],
          requestBody:{required:true,content:{'application/json':{schema:{type:'object',required:['memberId'],properties:{memberId:{type:'string'}}}}}},
          responses:{'200':{description:'Updated roster'},'403':errorResponse('Owner required'),'409':errorResponse('Cannot remove owner')}}
      },
      '/api/v1/cricket/teams/{id}/leave': {
        post: {tags:['Cricket'],summary:'Leave a team as a non-owner member',security:bearerSecurity,
          parameters:[{name:'id',in:'path',required:true,schema:{type:'string'}}],
          responses:{'200':{description:'Membership removed'},'409':errorResponse('Owner cannot leave')}}
      },
      '/api/v1/matches': {
        post: {
          tags: ['Matches'],
          summary: 'Create a shared match',
          security: bearerSecurity,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['config', 'representativeSide'],
                  properties: {
                    config: {$ref: '#/components/schemas/MatchConfig'},
                    representativeSide: {type: 'integer', enum: [0, 1]}
                  }
                }
              }
            }
          },
          responses: {
            '201': {description: 'Created match snapshot', content: {'application/json': {schema: {$ref: '#/components/schemas/SharedSnapshot'}}}},
            '400': errorResponse('Invalid request'),
            '409': errorResponse('Match already exists')
          }
        },
        get: {
          tags: ['Matches'],
          summary: 'List shared matches belonging to the authenticated representative (paginated)',
          security: bearerSecurity,
          parameters: [
            {name: 'filter', in: 'query', schema: {type: 'string', enum: ['All', 'Live', 'Completed'], default: 'All'}},
            {name: 'offset', in: 'query', schema: {type: 'integer', minimum: 0, maximum: 100000, default: 0}}
          ],
          responses: {'200': {description: 'Page of compact match summaries'}}
        }
      },
      '/api/v1/matches/{id}': {
        get: {
          tags: ['Matches'],
          summary: 'Get full authorized match snapshot for a representative',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          responses: {
            '200': {description: 'Match snapshot', content: {'application/json': {schema: {$ref: '#/components/schemas/SharedSnapshot'}}}},
            '404': errorResponse('Match not found')
          }
        }
      },
      '/api/v1/matches/{id}/invitations': {
        post: {
          tags: ['Matches'],
          summary: 'Generate a representative (single-use, 30m) or viewer (rotating, 7d) invitation',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['kind', 'expectedVersion'],
                  properties: {
                    kind: {type: 'string', enum: ['representative', 'viewer']},
                    expectedVersion: {type: 'integer', minimum: 0}
                  }
                }
              }
            }
          },
          responses: {'201': {description: 'Invitation with PIN, token, expiry, and deep link'}, '409': errorResponse('Version mismatch or slot filled')}
        }
      },
      '/api/v1/matches/{id}/join': {
        post: {
          tags: ['Matches'],
          summary: 'Redeem a representative invitation by token or PIN',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          requestBody: {
            required: true,
            content: {'application/json': {schema: {type: 'object', required: ['credential'], properties: {credential: {type: 'string', minLength: 8, maxLength: 128}}}}}
          },
          responses: {'200': {description: 'Updated match snapshot'}, '403': errorResponse('Invalid or expired invitation'), '409': errorResponse('Slot unavailable')}
        }
      },
      '/api/v1/matches/{id}/events': {
        post: {
          tags: ['Matches'],
          summary: 'Append an idempotent, version- and epoch-checked scoring event',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['eventId', 'expectedVersion', 'scoringEpoch', 'command'],
                  properties: {
                    eventId: {type: 'string'},
                    expectedVersion: {type: 'integer', minimum: 0},
                    scoringEpoch: {type: 'integer', minimum: 0},
                    command: {$ref: '#/components/schemas/ScoringCommand'}
                  }
                }
              }
            }
          },
          responses: {'200': {description: 'Updated snapshot'}, '400': errorResponse('Invalid cricket command'), '403': errorResponse('Not active scorer'), '409': errorResponse('Version or epoch conflict')}
        }
      },
      '/api/v1/matches/{id}/undo': {
        post: {
          tags: ['Matches'],
          summary: 'Audited undo of the latest scoring event before handover or result confirmation',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['expectedVersion', 'scoringEpoch', 'correctionId', 'targetEventId'],
                  properties: {
                    expectedVersion: {type: 'integer', minimum: 0},
                    scoringEpoch: {type: 'integer', minimum: 0},
                    correctionId: {type: 'string'},
                    targetEventId: {type: 'string'}
                  }
                }
              }
            }
          },
          responses: {'200': {description: 'Updated snapshot'}, '403': errorResponse('Undo not permitted'), '409': errorResponse('Version, epoch, or target mismatch')}
        }
      },
      '/api/v1/matches/{id}/confirm-innings': {
        post: {
          tags: ['Matches'],
          summary: 'Confirm first innings break and transfer scoring authority',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          requestBody: {required: true, content: {'application/json': {schema: {$ref: '#/components/schemas/VersionedChange'}}}},
          responses: {'200': {description: 'Updated snapshot with incremented scoringEpoch'}, '403': errorResponse('Not active scorer'), '409': errorResponse('Conflict')}
        }
      },
      '/api/v1/matches/{id}/fallback-scorer': {
        post: {
          tags: ['Matches'],
          summary: 'Reclaim scoring authority before second innings starts (previous scorer only)',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          requestBody: {required: true, content: {'application/json': {schema: {$ref: '#/components/schemas/VersionedChange'}}}},
          responses: {'200': {description: 'Updated snapshot'}, '403': errorResponse('Only previous scorer allowed'), '409': errorResponse('Fallback not available')}
        }
      },
      '/api/v1/matches/{id}/confirm-result': {
        post: {
          tags: ['Matches'],
          summary: 'Independently confirm the completed match result',
          security: bearerSecurity,
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'string'}}],
          requestBody: {
            required: true,
            content: {'application/json': {schema: {type: 'object', required: ['expectedVersion'], properties: {expectedVersion: {type: 'integer', minimum: 0}}}}}
          },
          responses: {'200': {description: 'Updated snapshot'}, '409': errorResponse('Match not completed or version conflict')}
        }
      }
    }
  };
}

const SWAGGER_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Pitchmate API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"/>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: '/docs/openapi.json',
      dom_id: '#swagger-ui',
      deepLinking: true,
      persistAuthorization: false
    });
  </script>
</body>
</html>`;

function tokensEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createDocsRouter(options: {enableDocs: boolean; docsToken: string | null; version?: string}): Router {
  const router = express.Router();
  if (!options.enableDocs) {
    return router;
  }

  if (options.docsToken) {
    const expected = options.docsToken;
    router.use((req: Request, res: Response, next: NextFunction) => {
      const candidate =
        req.header('X-Docs-Token') ??
        req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1]?.trim() ??
        '';
      if (!candidate || !tokensEqual(candidate, expected)) {
        res.status(401).json({error: 'Documentation access token required'});
        return;
      }
      next();
    });
  }

  const spec = buildOpenApiSpec(options.version);
  router.get('/openapi.json', (_req, res) => {
    res.set('Cache-Control', 'no-store').json(spec);
  });
  router.get('/', (_req, res) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data:; connect-src 'self'"
    );
    res.set('Cache-Control', 'no-store').type('html').send(SWAGGER_HTML);
  });

  return router;
}

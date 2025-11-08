import { createSchema, createYoga } from 'graphql-yoga';
import { GraphQLError } from 'graphql';
import OpenAI from 'openai';

type Env = {
	OPENAI_API_KEY: string;
};

const typeDefs = /* GraphQL */ `
	type Query {
		hello: String!
		chatResponse(prompt: String!): String!
	}
`;

const schema = createSchema({
	typeDefs,
	resolvers: {
		Query: {
			hello: () => 'Hello from Cloudflare Workers + GraphQL + OpenAI',
			chatResponse: async (_parent: unknown, args: { prompt: string }, context: YogaContext) => {
				const prompt = args.prompt?.trim();
				if (!prompt) {
					throw new GraphQLError('Prompt is required');
				}

				const response = await context.openai.chat.completions.create({
					model: 'gpt-4o-mini',
					messages: [
						{
							role: 'system',
							content: `You are a helpful assistant that answers concise questions for a React demo running on Cloudflare Workers.`,
						},
						{
							role: 'user',
							content: prompt,
						},
					],
				});

				const text = response.choices[0]?.message?.content?.trim();
				return text && text.length > 0 ? text : 'No content returned by OpenAI.';
			},
		},
	},
});

type YogaContext = {
	env: Env;
	openai: OpenAI;
};

const yogaApp = createYoga<{ env: Env }>({
	schema,
	graphqlEndpoint: '/graphql',
	fetchAPI: { Request, Response, Headers },
	context: async ({ env }): Promise<YogaContext> => {
		if (!env.OPENAI_API_KEY) {
			throw new GraphQLError('OPENAI_API_KEY is not configured.');
		}

		const openai = new OpenAI({
			apiKey: env.OPENAI_API_KEY,
			fetch,
		});

		return {
			env,
			openai,
		};
	},
});

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		if (url.pathname === '/' && request.method === 'GET') {
			return new Response('OK: send GraphQL requests to /graphql', {
				headers: { 'content-type': 'text/plain; charset=utf-8' },
			});
		}

		return yogaApp.fetch(request, { env });
	},
} satisfies ExportedHandler<Env>;

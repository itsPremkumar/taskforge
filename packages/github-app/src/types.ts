/**
 * The shape of a GitHub PR webhook event (pull_request action).
 */
export interface PullRequestEvent {
  action: string;
  number: number;
  pull_request: {
    number: number;
    title: string;
    body?: string;
    head: {
      ref: string;
      sha: string;
      repo: {
        name: string;
        owner: {
          login: string;
        };
        full_name: string;
      };
    };
    base: {
      ref: string;
      repo: {
        name: string;
        owner: {
          login: string;
        };
        full_name: string;
      };
    };
    user: {
      login: string;
      type: string;
    };
    html_url: string;
    diff_url: string;
  };
  repository: {
    name: string;
    owner: {
      login: string;
    };
    full_name: string;
    default_branch: string;
  };
  installation: {
    id: number;
  };
}

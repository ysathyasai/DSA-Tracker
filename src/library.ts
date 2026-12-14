import { create, levels, type Row } from './model'

// Each snippet is a C++17 fragment with locally named inputs.
const syllabus = [
  'C++ STL|C++ basics|Choose a container by access pattern|Vectors,Iterators,Erase-remove|sort(v.begin(), v.end()); v.erase(unique(v.begin(), v.end()), v.end());|O(n log n) / O(log n)|unique only groups adjacent duplicates. Test an empty vector.|remove-duplicates-from-sorted-array group-anagrams insert-delete-getrandom-o1-duplicates-allowed',
  'Time and space complexity|C++ STL|Estimate worst-case work from constraints|Growth rates,Amortization,Auxiliary storage|for (long long i=n; i>0; i/=2) ++steps;|O(log n) / O(1)|Count nested library calls. Check n=0 and powers of two.|power-of-two powx-n median-of-two-sorted-arrays',
  'Arrays|C++ STL|Transform data in one pass|Traversal,In-place writes,Index mapping|int k=0; for(int x:v) if(x) v[k++]=x; fill(v.begin()+k,v.end(),0);|O(n) / O(1)|Do not overwrite unread elements. Test all zeroes.|move-zeroes product-of-array-except-self first-missing-positive',
  'Strings|Arrays|Compare character frequencies|Counting,Normalization,Subsequences|array<int,256> f{}; for(unsigned char c:s) ++f[c];|O(n) / O(1)|Signed char can be negative. Check spaces and case.|valid-anagram longest-palindromic-substring minimum-window-substring',
  'Sorting algorithms|Arrays|Order records with a strict comparator|Partitioning,Merge sort,Stable sorting|stable_sort(v.begin(),v.end(),[](auto a,auto b){return a.first<b.first;});|O(n log n) / O(n) with buffer|Never use <= for ordering. Include ties.|merge-sorted-array sort-colors count-of-smaller-numbers-after-self',
  'Hashing|Arrays|Find complements with a lookup table|Frequency maps,Membership,Complement search|unordered_set<int> seen; for(int x:v){ if(seen.count(k-x)) return true; seen.insert(x); }|Expected O(n) / O(n)|Check before inserting to avoid pairing an item with itself. Include duplicates.|two-sum longest-consecutive-sequence substring-with-concatenation-of-all-words',
  'Two pointers|Sorting algorithms|Eliminate ranges with monotone movement|Opposite ends,Fast and slow,Sorted pairs|int l=0,r=int(v.size())-1; while(l<r){long long s=0LL+v[l]+v[r]; if(s==k) return true; if(s<k) ++l; else --r;}|O(n) / O(1)|Justify sorted order. Test two equal numbers.|valid-palindrome 3sum trapping-rain-water',
  'Sliding window|Two pointers|Maintain an invariant on a contiguous range|Fixed windows,Variable windows,Frequency counts|int l=0; long long sum=0; for(int r=0;r<n;++r){sum+=v[r]; while(l<=r && sum>k)sum-=v[l++]; best=max(best,r-l+1);}|O(n) / O(1)|This sum window needs nonnegative inputs. Try k=0.|maximum-average-subarray-i longest-substring-without-repeating-characters minimum-window-substring',
  'Prefix sums|Arrays|Answer range queries by subtraction|Half-open ranges,Difference arrays,Prefix frequencies|vector<long long> p(n+1); for(int i=0;i<n;i++)p[i+1]=p[i]+v[i]; // [l,r): p[r]-p[l]|O(n) build / O(n)|Include the empty prefix. Test queries starting at zero.|find-pivot-index subarray-sum-equals-k count-of-range-sum',
  'Kadane’s algorithm|Arrays|Decide whether to extend or restart|Ending state,Global optimum,Circular sums|long long best=v.at(0),cur=best; for(int i=1;i<n;i++){ cur=max<long long>(v[i],cur+v[i]); best=max(best,cur); }|O(n) / O(1)|Guard empty input. Initializing to zero fails for all negatives.|best-time-to-buy-and-sell-stock maximum-subarray maximum-sum-of-rectangle-no-larger-than-k',
  'Binary search|Sorting algorithms|Locate a monotone boundary|Lower bound,Upper bound,Search on answer|int l=0,r=n; while(l<r){int m=l+(r-l)/2; if(ok(m)) r=m; else l=m+1;} // lower_bound|O(log n) probes / O(1)|Test no solution and every value valid. Ensure progress.|binary-search koko-eating-bananas split-array-largest-sum',
  'Linked lists|C++ pointers|Change links without losing nodes|Reversal,Sentinels,Cycle detection|ListNode* prev=nullptr; while(head){auto next=head->next; head->next=prev; prev=head; head=next;}|O(n) / O(1)|Save next before rewiring. Try a null head.|reverse-linked-list reorder-list reverse-nodes-in-k-group',
  'Stacks|Arrays|Resolve pending elements in order|LIFO,Monotonic stack,Bracket matching|stack<int> st; for(int i=0;i<n;++i){while(!st.empty() && v[st.top()]<v[i]){ans[st.top()]=i;st.pop();}st.push(i);}|O(n) / O(n)|Choose strictness carefully. Try a plateau.|valid-parentheses daily-temperatures largest-rectangle-in-histogram',
  'Queues and deques|Sliding window|Maintain window maxima|FIFO,Monotonic deque,Expiration|deque<int> q; for(int i=0;i<n;++i){while(!q.empty() && q.front()<=i-k)q.pop_front(); while(!q.empty() && v[q.back()]<=v[i])q.pop_back(); q.push_back(i); if(i>=k-1)ans.push_back(v[q.front()]);}|O(n) / O(k)|Expire by index. Check k=1 and k=n.|implement-queue-using-stacks design-circular-queue sliding-window-maximum',
  'Recursion|Stacks|Prove termination with a smaller subproblem|Base cases,Call stack,Divide and conquer|long long power(long long x,int n){ if(!n)return 1; auto y=power(x,n/2); return y*y*(n%2?x:1); }|O(log n) / O(log n)|Assumes n>=0 and result fits. Check exponent zero.|fibonacci-number powx-n parsing-a-boolean-expression',
  'Backtracking|Recursion|Explore a decision tree and undo state|Subsets,Pruning,Permutations|void dfs(int i){ if(i==n){emit();return;} dfs(i+1);path.push_back(v[i]);dfs(i+1);path.pop_back(); }|O(2^n) visits / O(n)|Undo each push. Check repeated values and empty choices.|binary-watch subsets n-queens',
  'Bit manipulation|C++ basics|Use masks to represent subsets|XOR,Low bit,Mask iteration|unsigned x=mask; int count=0; while(x){x&=x-1; ++count;}|O(set bits) / O(1)|Use unsigned shifts within width. Check zero.|single-number single-number-iii minimum-number-of-k-consecutive-bit-flips',
  'Trees|Recursion|Aggregate subtree information|Preorder,Inorder,Postorder|int height(TreeNode* t){return t?1+max(height(t->left),height(t->right)):0;}|O(n) / O(height)|Distinguish edges and nodes. Try a skewed tree.|maximum-depth-of-binary-tree binary-tree-level-order-traversal binary-tree-maximum-path-sum',
  'Binary search trees|Trees|Use ordered subtrees for lookup|Bounds,Successor,Inorder rank|while(t && t->val!=k)t=k<t->val?t->left:t->right;|O(height) / O(1)|Validate ancestor bounds too. Check duplicates.|search-in-a-binary-search-tree validate-binary-search-tree recover-a-tree-from-preorder-traversal',
  'Heaps and priority queues|C++ STL|Keep only the k best candidates|Top k,Min heap,K-way merge|priority_queue<int,vector<int>,greater<int>> q; for(int x:v){q.push(x); if(q.size()>k)q.pop();}|O(n log(k+1)) / O(k)|Default heap exposes maximum. Check k=0 before top.|last-stone-weight kth-largest-element-in-an-array merge-k-sorted-lists',
  'Greedy algorithms|Sorting algorithms|Prove a local choice with an exchange|Interval selection,Exchange argument,Reachability|sort(endStart.begin(),endStart.end()); for(auto [end,start]:endStart)if(start>=last){++count;last=end;}|O(n log n) / O(log n)|Sort by finish. Decide if touching intervals overlap.|assign-cookies non-overlapping-intervals candy',
  'Graphs|C++ STL|Represent relationships and components|Adjacency lists,Directed edges,Connectivity|vector<vector<int>> g(n); for(auto [u,v]:edges){ g[u].push_back(v);g[v].push_back(u); }|O(V+E) / O(V+E)|Only add reverse edges for undirected graphs. Include isolated nodes.|find-if-path-exists-in-graph number-of-provinces critical-connections-in-a-network',
  'BFS and DFS|Graphs|Visit reachable vertices once|Layer traversal,Depth search,Flood fill|queue<int> q; q.push(s);dist[s]=0;while(!q.empty()){int u=q.front();q.pop();for(int v:g[u])if(dist[v]==-1){dist[v]=dist[u]+1;q.push(v);}}|O(V+E) / O(V)|Mark on enqueue. Check cycles and disconnected input.|flood-fill number-of-islands word-ladder',
  'Topological sorting|Graphs|Order prerequisites or detect cycles|Indegree,Kahn’s algorithm,DAG ordering|queue<int> q;for(int i=0;i<n;++i)if(!in[i])q.push(i);while(!q.empty()){int u=q.front();q.pop();order.push_back(u);for(int v:g[u])if(--in[v]==0)q.push(v);}|O(V+E) / O(V)|Compare output size with n. Test a self-loop.|find-the-town-judge course-schedule-ii sort-items-by-groups-respecting-dependencies',
  'Shortest paths|Heaps and priority queues|Relax weighted paths in distance order|Dijkstra,Bellman-Ford,0-1 BFS|using P=pair<long long,int>;priority_queue<P,vector<P>,greater<P>>q;dist[s]=0;q.push({0,s});while(!q.empty()){auto [d,u]=q.top();q.pop();if(d!=dist[u])continue;for(auto [v,w]:g[u])if(d+w<dist[v])q.push({dist[v]=d+w,v});}|O(E log E) / O(V+E)|Dijkstra needs nonnegative weights. Guard unreachable vertices.|find-if-path-exists-in-graph network-delay-time minimum-cost-to-make-at-least-one-valid-path-in-a-grid',
  'Disjoint Set Union|Graphs|Merge components under edge insertions|Path compression,Union by size,Cycle tests|int root(int x){return p[x]==x?x:p[x]=root(p[x]);} void join(int a,int b){a=root(a);b=root(b);if(a==b)return;if(sz[a]<sz[b])swap(a,b);p[b]=a;sz[a]+=sz[b];}|Amortized O(α(n)) / O(n)|Initialize p with iota and sizes to one. Check repeated edges.|find-if-path-exists-in-graph redundant-connection making-a-large-island',
  'Dynamic programming|Recursion|Define state, transition and evaluation order|Memoization,Tabulation,Knapsack|vector<int> dp(W+1); for(auto [w,x]:items)for(int j=W;j>=w;--j)dp[j]=max(dp[j],dp[j-w]+x);|O(nW) / O(W)|Ascending iteration reuses items. Try capacity zero.|climbing-stairs coin-change distinct-subsequences',
  "Tries|Trees|Share prefixes between words|Prefix nodes,Terminal flag,Bitwise trie|vector<array<int,26>> t(1); int u=0; for(char c:s){int i=c-'a';if(!t[u][i]){t[u][i]=t.size();t.emplace_back();}u=t[u][i];}|O(L) insert / O(26L)|Validate lowercase input. Mark word ends even for prefixes.|longest-common-prefix implement-trie-prefix-tree word-search-ii",
  'Segment trees|Trees|Combine aggregates over changing ranges|Associativity,Range queries,Lazy updates|long long sum(int l,int r){long long s=0;for(l+=n,r+=n;l<r;l/=2,r/=2){if(l&1)s+=t[l++];if(r&1)s+=t[--r];}return s;}|O(log n) / O(n)|Build parents from leaves at n first. Right bound is exclusive.|range-sum-query-immutable range-sum-query-mutable falling-squares',
  'Fenwick trees|Prefix sums|Maintain mutable prefix sums|Low bit,Point updates,Inversion counting|void add(int i,int x){for(;i<=n;i+=i&-i)bit[i]+=x;} long long sum(int i){long long s=0;for(;i>0;i-=i&-i)s+=bit[i];return s;}|O(log n) / O(n)|One-based updates starting at zero never terminate. Compress large coordinates.|range-sum-query-immutable range-sum-query-mutable reverse-pairs',
  'Advanced competitive programming|Dynamic programming|Combine modular arithmetic and efficient searches|Exponentiation,Modular inverse,Combinatorics|long long modpow(long long a,int n,int m){long long r=1%m;for(a%=m;n;n/=2,a=a*a%m)if(n&1)r=r*a%m;return r;}|O(log n) / O(1)|Require positive modulus and nonnegative exponent. Prove coprimality before inversion.|count-primes super-pow count-ways-to-make-array-with-product',
]
const functionsByTopic = [
  'sort, unique, vector::erase, reserve',
  'size, capacity, log2',
  'fill, rotate, reverse',
  'substr, find, isalnum',
  'sort, stable_sort, merge, nth_element',
  'count, find, emplace, reserve',
  'sort, swap, reverse',
  'array::fill, unordered_map::erase',
  'partial_sum, accumulate',
  'max, min, max_element',
  'lower_bound, upper_bound, binary_search',
  'forward_list::splice_after, reverse',
  'stack::top, push, pop, empty',
  'deque::push_back, pop_front, front, back',
  'function, pair, make_pair',
  'next_permutation, push_back, pop_back',
  'bitset::count, test, flip',
  'queue::front, push, pop',
  'set::lower_bound, upper_bound, find',
  'make_heap, push_heap, pop_heap, greater',
  'sort, min, max, tie',
  'vector::emplace_back, resize',
  'queue::push, stack::top, fill',
  'queue::pop, vector::size',
  'priority_queue::emplace, greater, numeric_limits',
  'iota, swap, vector::assign',
  'fill, accumulate, max, min',
  'array::fill, vector::emplace_back',
  'min, max, gcd, vector::resize',
  'lower_bound, sort, unique',
  'gcd, lcm, next_permutation',
]
export const curriculum = syllabus.map((s, index) => {
  const [title, prerequisites, objective, concepts, code, cost, pitfalls, links] = s.split('|')
  return create('topic', {
    id: 'topic-' + index,
    title,
    prerequisites,
    objective,
    concepts,
    code,
    cost,
    pitfalls,
    links,
    functions: functionsByTopic[index],
    order: String(index),
    date: '',
    requirements:
      'Explain the invariant, solve a hard problem independently, recall three solutions and reach 80% mastery.',
  })
})
export function practice(t: Row) {
  const list = (t.links || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((slug, i) =>
      create('problem', {
        title: slug
          .split('-')
          .map((s) => s[0]?.toUpperCase() + s.slice(1))
          .join(' '),
        platform: 'LeetCode',
        difficulty: levels[i] || 'Medium',
        topic: t.title,
        url: 'https://leetcode.com/problems/' + slug + '/',
      }),
    )
  if (t.title === 'Sorting algorithms')
    list.push(
      create('problem', {
        title: 'Helpful Maths',
        external: '339A',
        platform: 'Codeforces',
        difficulty: 'Easy',
        topic: t.title,
        url: 'https://codeforces.com/problemset/problem/339/A',
      }),
    )
  if (t.title === 'Graphs')
    list.push(
      create('problem', {
        title: 'Building Roads',
        platform: 'CSES',
        difficulty: 'Medium',
        topic: t.title,
        url: 'https://cses.fi/problemset/task/1666/',
      }),
    )
  return list
}
export const drills = [
  [
    'Sliding window',
    'Find the longest contiguous stretch containing at most two distinct values.',
    'Shrink from the left while the frequency map has more than two keys.',
  ],
  [
    'Two pointers',
    'Count distinct pairs summing to k in sorted input with O(1) extra space.',
    'The extreme sum determines which end can be eliminated.',
  ],
  [
    'Prefix sums',
    'Answer a million static interval sum queries.',
    'Subtract cumulative values at the two boundaries.',
  ],
  [
    'Hashing',
    'Find the first repeated ID in an unsorted stream in expected linear time.',
    'Record each seen key for constant expected membership checks.',
  ],
  [
    'Kadane’s algorithm',
    'Find the maximum nonempty contiguous sum in a signed array with constant space.',
    'An ending sum below zero cannot help a future interval.',
  ],
  [
    'Binary search',
    'Locate the first timestamp at or above t in a sorted log.',
    'Each comparison excludes half of the possible boundaries.',
  ],
  [
    'Binary search on answer',
    'Minimize the largest load when splitting positive weights into k consecutive groups.',
    'A greedy packing check stays feasible as the limit rises.',
  ],
  [
    'Monotonic stack',
    'For every day find how long until a warmer day, in linear time.',
    'Resolve colder pending indices as a warmer day arrives.',
  ],
  [
    'Monotonic deque',
    'Stream the largest value among the last k measurements in linear time.',
    'Expire old indices from the front and remove dominated ones at the back.',
  ],
  [
    'Heap',
    'Merge k sorted event streams without materializing them.',
    'Only the smallest current head can be emitted.',
  ],
  [
    'BFS',
    'Find the fewest moves to a target in a maze with unit steps.',
    'Explore all cells at a distance before the next layer.',
  ],
  [
    'DFS',
    'Compute each subtree size in a rooted tree in one traversal.',
    'Accumulate child results on return.',
  ],
  [
    'Backtracking',
    'Generate all placements of queens with no attacking pairs.',
    'Place a safe queen then undo the choice after exploring its descendants.',
  ],
  [
    'Greedy',
    'Attend as many non-overlapping meetings as possible.',
    'An earliest finish leaves at least as much room for later choices.',
  ],
  [
    'Dynamic programming',
    'Count paths on a blocked grid moving only right or down.',
    'Each cell reuses counts from the top and left.',
  ],
  [
    'Union find',
    'After each new undirected road, report whether two cities are connected.',
    'Merge endpoints and compare component representatives.',
  ],
  [
    'Topological sorting',
    'Schedule builds so each dependency finishes before its consumer.',
    'Repeatedly remove zero-indegree tasks and check for cycles.',
  ],
  [
    'Shortest paths',
    'Find minimum delivery costs from one depot with nonnegative road tolls.',
    'Finalize the closest unsettled location and relax outgoing edges.',
  ],
]
export const drillTopics = [7, 6, 8, 5, 9, 10, 10, 12, 13, 19, 22, 22, 15, 20, 26, 25, 23, 24]
export const extras = [
  [
    'STL containers',
    'vector, string, map, unordered_map, set, unordered_set',
    'vector<int> v(5); string s="forge"; map<string,int> ordered; unordered_map<string,int> freq; ++freq[s]; set<int> keys; unordered_set<int> ids;',
    'Map and set lookup O(log n). Hash lookup expected O(1), worst O(n). Vector indexing O(1), push_back amortized O(1).',
  ],
  [
    'Algorithms library',
    'Iterators, bounds and sorting',
    'sort(v.begin(),v.end()); auto it=lower_bound(v.begin(),v.end(),x); if(it!=v.end()) cout<<*it; long long total=accumulate(v.begin(),v.end(),0LL);',
    'Use half-open ranges. Sorting costs O(n log n), lower_bound O(log n) on sorted vectors. Reallocation invalidates iterators.',
  ],
  [
    'Math & contest tricks',
    'GCD, LCM, arithmetic series, fast input',
    'ios::sync_with_stdio(false); cin.tie(nullptr); auto g=gcd(a,b); auto l=lcm(a,b); long long sum=1LL*n*(n+1LL)/2;',
    'Sum 1 through n = n(n+1)/2. Check overflow before multiplication. GCD runs in O(log min(a,b)) for positive values.',
  ],
].map(([category, title, code, notes], i) =>
  create('note', { category, title, code, notes, id: 'ref-' + i, date: '' }),
)
